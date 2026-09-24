import { and, eq } from "drizzle-orm";
import { matchPlayers, matches, type Db } from "@campus-ball/db";
import { acceptsMatchActions } from "@campus-ball/shared/match-rules";
import type { MatchStatus, PlayerSource } from "@campus-ball/shared";
import { ApiError } from "../errors";
import { loadMatchForUpdate, recordEvent } from "./repository";
import { promoteFromWaitlist } from "./rsvp";
import { deriveStatus } from "./state";
import { applyStatusTransition } from "./transition";
import { loadSquadMatchAuthority } from "./authority";
import { controlsRosterSide } from "./squad-side";

/**
 * Removing a player the host added — CB-33, and the exit `addPlayer` shipped without.
 *
 * Without it a mis-tap is permanent: a `host_added` row cannot be removed and cannot even be
 * set to `out`, because `setRsvp` addresses players by `userId` and theirs is null. So a
 * double submit leaves a phantom counting toward the threshold, and if it crosses
 * `minPlayers` the match locks and the squad is told the game is on for somebody who does
 * not exist — this product's promise inverted by the feature meant to protect it.
 */

/**
 * Whether this row may be removed through this route.
 *
 * **Scoped to `host_added`, and that scoping is the safety of the whole thing.** A handler
 * that deletes any roster row is a far larger authority than the one approved: it would let
 * a host silently remove a member who had answered, leaving them to find out by noticing
 * they are gone. `decideGuestApproval` is the precedent for scoping a host action to one
 * source.
 *
 * A pending `web_guest` is refused here too. Declining somebody who asked to come is a
 * different operation with a different meaning from undoing your own entry, and it should
 * not arrive by accident through a route named for the second one.
 */
export function decideRemovePlayer(args: {
  isHost: boolean;
  status: MatchStatus;
  source: PlayerSource | null;
}): void {
  if (!args.isHost) throw new ApiError("forbidden", "Only the host can remove a player");
  if (args.status === "cancelled") {
    throw new ApiError("match_cancelled", "This match was cancelled");
  }
  if (!acceptsMatchActions(args.status)) {
    // Refused once the match is over so history cannot be edited after the fact: attendance
    // and no-shows are derived from the roster, and removing a row afterwards would rewrite
    // what happened.
    throw new ApiError("rsvp_closed", "This match is no longer taking changes");
  }
  if (args.source === null) throw new ApiError("not_found", "Player not found");
  if (args.source !== "host_added") {
    throw new ApiError("forbidden", "Only a player the host added can be removed");
  }
}

/**
 * Deletes the row and moves the match if that dropped it below the threshold.
 *
 * **A hard delete, decided rather than defaulted.** There is no `removedAt` column and
 * adding one is a migration, which needs the owner brief by brief; the soft alternative —
 * setting `rsvp` to `out` — leaves the phantom on the roster, which is the thing being
 * removed. So the row goes and `player.host_removed` carries the history, which is this
 * board's rule anyway: reliability is derived from the log rather than stored.
 *
 * **A lock snapshot may already reference the deleted id, and that is safe by construction
 * rather than by luck.** `selectNoShowCandidates` iterates the players it *fetched* and
 * tests each against the snapshot set, so an id whose row no longer exists never becomes a
 * candidate. Checked rather than assumed, because the opposite implementation — iterating
 * the snapshot and looking each id up — would have marked a ghost.
 *
 * Uses `applyStatusTransition` like every other write that can move a match. Removing a
 * confirmed player can drop a locked match below its threshold, which is precisely the
 * at-risk transition the four hand-written copies disagreed about.
 */
export async function removePlayer(
  db: Db,
  args: { matchId: string; playerId: string; hostId: string; now?: Date },
): Promise<void> {
  const now = args.now ?? new Date();
  await db.transaction(async (tx) => {
    const loaded = await loadMatchForUpdate(tx, args.matchId);
    const [match] = await tx
      .select({
        hostId: matches.hostId,
        organizerUserId: matches.organizerUserId,
        squadId: matches.squadId,
        awaySquadId: matches.awaySquadId,
        homeSquadAcceptedAt: matches.homeSquadAcceptedAt,
        homeSquadDeclinedAt: matches.homeSquadDeclinedAt,
        awaySquadAcceptedAt: matches.awaySquadAcceptedAt,
        awaySquadDeclinedAt: matches.awaySquadDeclinedAt,
        cancelledAt: matches.cancelledAt,
        kickoffAt: matches.kickoffAt,
        lockedAt: matches.lockedAt,
      })
      .from(matches)
      .where(eq(matches.id, args.matchId));
    if (!match) throw new ApiError("not_found", "Match not found");

    const [target] = await tx
      .select({
        id: matchPlayers.id,
        source: matchPlayers.source,
        guestName: matchPlayers.guestName,
        squadId: matchPlayers.squadId,
      })
      .from(matchPlayers)
      .where(and(eq(matchPlayers.id, args.playerId), eq(matchPlayers.matchId, args.matchId)));

    const statusBefore = deriveStatus(loaded.facts, loaded.players, loaded.roles, now);
    const authority = await loadSquadMatchAuthority(tx, match, args.hostId, now);
    decideRemovePlayer({
      isHost: match.awaySquadId === null
        ? match.hostId === args.hostId
        : authority.canManageRoster && controlsRosterSide(match, authority, target?.squadId ?? null),
      status: statusBefore,
      source: target?.source ?? null,
    });

    await tx.delete(matchPlayers).where(
      and(eq(matchPlayers.id, args.playerId), eq(matchPlayers.matchId, args.matchId)),
    );
    // Recorded before the transition so the log reads in the order things happened, and
    // carrying the name because the row it came from no longer exists to be looked up.
    await recordEvent(tx, {
      kind: "player.host_removed",
      matchId: args.matchId,
      userId: args.hostId,
      payload: { playerId: args.playerId, name: target?.guestName ?? null },
    });

    /**
     * The freed place is offered to the waitlist, exactly as `setRsvp` does — the finding
     * left open when this route shipped.
     *
     * **Before the status is derived, not after, and the ordering is the behaviour.** A
     * locked match at its cap that loses one confirmed player and promotes one waitlisted
     * player has the same confirmed count it started with. Promoting afterwards would derive
     * `at_risk` from the momentary gap and fire the at-risk transition — telling the squad a
     * ball is in trouble because the host corrected a typo, which is the false alarm this
     * product exists to avoid.
     *
     * The promoted ids are not returned. `setRsvp` returns them and no caller reads them;
     * the roster the route sends back already carries the promotion, and inventing a second
     * unread channel would be the shape CB-24 was briefed to hunt.
     */
    await promoteFromWaitlist(tx, args.matchId, now);

    const after = await loadMatchForUpdate(tx, args.matchId);
    const statusAfter = deriveStatus(after.facts, after.players, after.roles, now);
    await applyStatusTransition(tx, {
      matchId: args.matchId,
      statusBefore,
      lockedAtBefore: loaded.facts.lockedAt,
      statusAfter,
      after,
      now,
    });
  });
}
