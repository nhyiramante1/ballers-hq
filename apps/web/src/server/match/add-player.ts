import { refreshProvisionalAutomaticLineup } from "../lineup/service";
import { RATING_WINDOW_MS } from '@campus-ball/shared';
import { arrivalAttendance } from "@campus-ball/shared/arrivals";
import { and, eq, isNull } from "drizzle-orm";
import { matchPlayers, matches, profiles, squadMembers, type Db } from "@campus-ball/db";
import { acceptsMatchActions } from "@campus-ball/shared/match-rules";
import { addPlayerInput, type AddPlayerInput, type MatchStatus } from "@campus-ball/shared";
import { ApiError } from "../errors";
import { isLockEffect, notifyLineupFinalized, notifyMatchLocked } from "../push/match-events";
import { bestEffortApnsSender } from "../push/runtime";
import { notifyNewPlayerToRate } from "../push/new-player-to-rate";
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
 * Match capacity limits the pitch, not attendance. Every host-added player is confirmed; the
 * automatic lineup places overflow on that player's own squad bench.
 */
export function decideAddPlayer(args: {
  isHost: boolean;
  status: MatchStatus;
  isFull: boolean;
  usesWaitlist?: boolean;
  attendanceOpen?: boolean;
}): AddPlayerDecision {
  // `not_found` rather than `forbidden` would be the wrong trade here: the caller already
  // knows the match exists — they are looking at it — so hiding it says nothing and costs a
  // usable message.
  if (!args.isHost) throw new ApiError("forbidden", "Only a match controller can add a player");
  if (args.status === "cancelled") {
    throw new ApiError("match_cancelled", "This match was cancelled");
  }
  if (!acceptsMatchActions(args.status) && !(args.status === "completed" && args.attendanceOpen === true)) {
    throw new ApiError("rsvp_closed", "This match is no longer taking changes");
  }
  return { rsvp: "in" };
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
        ratingsRevealAt: matches.ratingsRevealAt, ratingsRevealedAt: matches.ratingsRevealedAt, endedAt: matches.endedAt,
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
    const additionsOpen = match.ratingsRevealedAt === null && now < (match.ratingsRevealAt ?? new Date((match.endedAt ?? new Date(match.kickoffAt.getTime() + loaded.facts.durationMin * 60_000)).getTime() + RATING_WINDOW_MS));
    const decision = decideAddPlayer({
      isHost: authority.canManageRoster,
      status: statusBefore,
      isFull: false,
      usesWaitlist: false,
      attendanceOpen: additionsOpen,
    });

    const isArrival = now >= match.kickoffAt;
    if (isArrival && !additionsOpen) {
      throw new ApiError("rsvp_closed", "Attendance has closed. Use attendance repair for existing players.");
    }
    const actualEnd = match.endedAt ?? new Date(match.kickoffAt.getTime() + loaded.facts.durationMin * 60_000);
    const addedAfterFullTimeAt = now >= actualEnd ? now : null;
    if (input.userId) {
      if (isArrival && input.userId === args.hostId) throw new ApiError("forbidden", "Use check-in to record your own arrival");
      const [member] = await tx.select({ userId: squadMembers.userId }).from(squadMembers)
        .innerJoin(profiles, eq(profiles.userId, squadMembers.userId))
        .where(and(eq(squadMembers.userId, input.userId), eq(squadMembers.squadId, rosterSquadId ?? match.squadId), isNull(profiles.suspendedAt)));
      if (!member) throw new ApiError("forbidden", "Choose an active member of this squad");
      const [existing] = await tx.select().from(matchPlayers).where(and(eq(matchPlayers.matchId, args.matchId), eq(matchPlayers.userId, input.userId)));
      if (existing && existing.squadId !== rosterSquadId) throw new ApiError("validation_failed", "An existing roster side cannot be changed");
      const firstCommittedAt = existing?.firstCommittedAt ?? (existing && !existing.commitmentTracked && isArrival ? null : now);
      const plan = { firstCommittedAt, arrangedArrivalAt: existing?.arrangedArrivalAt, addedAfterFullTimeAt };
      const arrival = isArrival ? { checkedInAt: existing?.checkedInAt ?? now, addedAfterFullTimeAt: existing?.addedAfterFullTimeAt ?? addedAfterFullTimeAt,
        attendance: existing?.checkedInAt ? existing.attendance : arrivalAttendance(plan, match.kickoffAt, now) } : {};
      if (existing) {
        await tx.update(matchPlayers).set({ rsvp: "in", isVerified: true, firstCommittedAt, commitmentTracked: existing.commitmentTracked || firstCommittedAt != null, ...arrival, updatedAt: now }).where(eq(matchPlayers.id, existing.id));
      } else {
        await tx.insert(matchPlayers).values({ matchId: args.matchId, userId: input.userId, source: "app", rsvp: "in", rsvpAt: now, firstCommittedAt: now, commitmentTracked: true, isVerified: true, squadId: rosterSquadId, ...arrival });
      }
    } else {
      await tx.insert(matchPlayers).values({
        matchId: args.matchId,
        userId: null,
        guestName: name,
        guestJerseyNo: input.jerseyNo,
        guestPreferredPosition: input.preferredPosition,
        rsvp: decision.rsvp,
        rsvpAt: now,
        firstCommittedAt: now, commitmentTracked: true, addedAfterFullTimeAt,
        source: "host_added",
        isVerified: true,
        squadId: rosterSquadId,
        ...(isArrival ? { checkedInAt: now, attendance: arrivalAttendance({ firstCommittedAt: now, addedAfterFullTimeAt }, match.kickoffAt, now) } : {}),
      });
    }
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
        userId: input.userId ?? null,
      },
    });

    // The first roster write after this release absorbs legacy waitlist rows into their squad's
    // bench in original RSVP order. No migration or one-off rewrite is needed.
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
    // Historical additions share the same placement policy while attendance corrections are open.
    await refreshProvisionalAutomaticLineup(tx, args.matchId, now, false, true);
    return effectsOfTransition(statusBefore, statusAfter);
  });
  if (isLockEffect(effects)) {
    await notifyMatchLocked(db, bestEffortApnsSender(), args.matchId);
    // CV-137. `applyStatusTransition`'s lock branch runs `generateAutomaticLineupOnLock`
    // unconditionally; this is that generation's own notification, self-gated on `auto` mode.
    await notifyLineupFinalized(db, bestEffortApnsSender(), args.matchId);
  }
  // #368: an account added after people have rated is someone new for them to rate. Self-gated on
  // the rating window and on the new player having played; never fails the add itself.
  if (args.userId) {
    try {
      await notifyNewPlayerToRate(db, bestEffortApnsSender(), args.matchId, args.userId, args.now);
    } catch (error) {
      console.error("[push] New player to rate failed", { matchId: args.matchId, error });
    }
  }
}
