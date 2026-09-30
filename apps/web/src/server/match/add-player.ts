import { eq } from "drizzle-orm";
import { matchPlayers, matches, type Db } from "@campus-ball/db";
import { acceptsMatchActions } from "@campus-ball/shared/match-rules";
import { addPlayerInput, type AddPlayerInput, type MatchStatus } from "@campus-ball/shared";
import { ApiError } from "../errors";
import { isLockEffect, notifyLineupFinalized, notifyMatchLocked } from "../push/match-events";
import { bestEffortApnsSender } from "../push/runtime";
import { acceptableName } from "../moderation/name-filter";
import { loadMatchForUpdate, recordEvent } from "./repository";
import { countsAsConfirmed, deriveStatus, effectsOfTransition } from "./state";
import { applyStatusTransition } from "./transition";
import { loadSquadMatchAuthority } from "./authority";
import { controlledRosterSquadIds, resolveRosterSideOrThrow } from "./squad-side";
import { promoteFromWaitlist } from "./rsvp";

/**
 * A host adding somebody who is not on the app.
 *
 * **The route and its input schema have been in the contract since before anything could
 * reach them** — the dead-contract shape this repo keeps finding. Approved by the owner on
 * 2026-08-16, and the reason it is not cosmetic is countability: the public poster records a
 * self-submitted `web_guest` request that does not count until approval. Host-add remains the
 * path for somebody the host can already vouch is coming, and therefore counts immediately.
 */

export type AddPlayerDecision = { rsvp: "in" | "waitlist" };

export function normalizeHostAddedName(value: string | undefined): string | null {
  return value === undefined ? null : acceptableName(value, "Guest name");
}

/**
 * Whether the add is allowed, and what the new row's RSVP should be.
 *
 * Separated from the write for the reason this codebase separates every such rule: the
 * decision is then assertable without a database, and the transaction below only carries it
 * out. `decideGuestApproval` and `decideRsvp` have the same shape.
 *
 * **`isVerified` is not a parameter because it is not a decision.** A host-added player is
 * always verified — the host adding them *is* the vouching, and there is nobody else left to
 * approve them. Inserting them unverified would reproduce exactly the problem this function
 * exists to solve.
 *
 * **A full match waitlists rather than refusing**, mirroring `decideRsvp` rather than
 * inventing a second rule for capacity: the intent is recorded, the person is promoted when
 * a place frees, and `countsAsConfirmed` keeps a waitlisted row out of the count so the cap
 * is still honoured. Flagged on the board as the one behaviour here the owner has not
 * explicitly decided.
 */
export function decideAddPlayer(args: {
  isHost: boolean;
  status: MatchStatus;
  isFull: boolean;
  usesWaitlist?: boolean;
}): AddPlayerDecision {
  // `not_found` rather than `forbidden` would be the wrong trade here: the caller already
  // knows the match exists — they are looking at it — so hiding it says nothing and costs a
  // usable message.
  if (!args.isHost) throw new ApiError("forbidden", "Only a match controller can add a player");
  if (args.status === "cancelled") {
    throw new ApiError("match_cancelled", "This match was cancelled");
  }
  if (!acceptsMatchActions(args.status)) {
    throw new ApiError("rsvp_closed", "This match is no longer taking changes");
  }
  return { rsvp: args.isFull && args.usesWaitlist !== false ? "waitlist" : "in" };
}

/**
 * Inserts the player and moves the match if that crossed the threshold.
 *
 * **This is the fifth write path that can lock a match**, and it uses
 * `applyStatusTransition` rather than a hand-written copy of the block. The probe found four
 * such copies and no two agreed — `claimShadowProfiles` wrote `status` without stamping
 * `lockedAt`, which would have made a later shortfall read as FILLING rather than AT_RISK
 * and left `adjudicateNoShows` skipping the match as `never_locked`. Adding a confirmed
 * player is exactly the kind of write that crosses a threshold, so writing a fifth copy here
 * is how that finding gets undone a day after it was made.
 *
 * Fullness is computed **inside** the transaction, on the locked rows, for the same reason
 * `approveGuest` does it there: a count read before the lock can be stale by the time the
 * insert lands, and two hosts adding simultaneously would both see room.
 */
export async function addPlayer(
  db: Db,
  args: { matchId: string; hostId: string; now?: Date } & AddPlayerInput,
): Promise<void> {
  const now = args.now ?? new Date();
  const parsed = addPlayerInput.safeParse(args);
  if (!parsed.success) {
    throw new ApiError("validation_failed", "Enter a guest name or jersey number from 1 to 99");
  }
  const input = parsed.data;
  const name = normalizeHostAddedName(input.name);
  const effects = await db.transaction(async (tx) => {
    const loaded = await loadMatchForUpdate(tx, args.matchId);
    const [match] = await tx
      .select({
        hostId: matches.hostId,
        organizerUserId: matches.organizerUserId,
        squadId: matches.squadId,
        awaySquadId: matches.awaySquadId,
        opponentName: matches.opponentName,
        homeSquadAcceptedAt: matches.homeSquadAcceptedAt,
        homeSquadDeclinedAt: matches.homeSquadDeclinedAt,
        awaySquadAcceptedAt: matches.awaySquadAcceptedAt,
        awaySquadDeclinedAt: matches.awaySquadDeclinedAt,
        lockedAt: matches.lockedAt,
        cancelledAt: matches.cancelledAt,
        kickoffAt: matches.kickoffAt,
      })
      .from(matches)
      .where(eq(matches.id, args.matchId));
    if (!match) throw new ApiError("not_found", "Match not found");

    const statusBefore = deriveStatus(loaded.facts, loaded.players, loaded.roles, now);
    const authority = await loadSquadMatchAuthority(tx, match, args.hostId);
    const rosterSquadId = resolveRosterSideOrThrow({
      match,
      requestedSquadId: input.squadId,
      availableSquadIds: match.awaySquadId === null
        ? []
        : controlledRosterSquadIds(match, authority),
    });
    const isFull = loaded.facts.maxPlayers !== null &&
      loaded.players.filter(countsAsConfirmed).length >= loaded.facts.maxPlayers;
    const decision = decideAddPlayer({
      isHost: match.awaySquadId === null ? match.hostId === args.hostId : authority.canManageRoster,
      status: statusBefore,
      isFull,
      usesWaitlist: match.awaySquadId !== null || loaded.facts.opponentName != null,
    });

    await tx.insert(matchPlayers).values({
      matchId: args.matchId,
      userId: null,
      // `guestName` and no `guestSnap`. That absence is load-bearing rather than incidental:
      // `claimShadowProfiles` attaches a `web_guest` row to a real account by matching on
      // the snap handle, so a row without one can never be claimed by anybody — which is
      // precisely why `adjudicateNoShows` must exclude this source rather than excluding
      // every row with no account.
      guestName: name,
      guestJerseyNo: input.jerseyNo,
      guestPreferredPosition: input.preferredPosition,
      rsvp: decision.rsvp,
      rsvpAt: now,
      source: "host_added",
      isVerified: true,
      squadId: rosterSquadId,
    });
    await recordEvent(tx, {
      kind: "player.host_added",
      matchId: args.matchId,
      userId: args.hostId,
      payload: {
        name,
        jerseyNo: input.jerseyNo ?? null,
        preferredPosition: input.preferredPosition ?? null,
        rsvp: decision.rsvp,
        squadId: rosterSquadId,
      },
    });

    // The first ordinary roster write after this release absorbs legacy waitlist rows into
    // the bench in their original RSVP order. No migration or one-off rewrite is needed.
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
    return effectsOfTransition(statusBefore, statusAfter);
  });
  if (isLockEffect(effects)) {
    await notifyMatchLocked(db, bestEffortApnsSender(), args.matchId);
    // CV-137. `applyStatusTransition`'s lock branch runs `generateAutomaticLineupOnLock`
    // unconditionally; this is that generation's own notification, self-gated on `auto` mode.
    await notifyLineupFinalized(db, bestEffortApnsSender(), args.matchId);
  }
}
