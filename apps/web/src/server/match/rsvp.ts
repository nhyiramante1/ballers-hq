import { arrivalAttendance, validArrangedArrival, resetsArrivalCommitment } from "@campus-ball/shared/arrivals";
import { and, eq } from "drizzle-orm";
import { matchPlayers, matchRoles, matches, squadMembers } from "@campus-ball/db";
import type { Db } from "@campus-ball/db";
import type { MatchStatus, Rsvp } from "@campus-ball/shared";
import { ApiError } from "../errors";
import { isLockEffect, notifyHostTransferred, notifyLineupFinalized, notifyMatchLocked } from "../push/match-events";
import { bestEffortApnsSender } from "../push/runtime";
import { notifyNearTargetProgress } from "./reach";
import { transferHostLocked } from "./host";
import { canInitiateHostTransfer, loadSquadMatchAuthority } from "./authority";
import { loadMatchForUpdate, recordEvent, type DbLike } from "./repository";
import { activeMembershipSquadIds, resolveRosterSideOrThrow } from "./squad-side";
import { applyStatusTransition } from "./transition";
import {
  countsAsConfirmed,
  decideRsvp,
  deriveStatus,
  effectsOfTransition,
  rsvpCountsAsConfirmed,
  type MatchEffect,
} from "./state";

export type SetRsvpResult = {
  statusBefore: MatchStatus;
  statusAfter: MatchStatus;
  /** What the RSVP actually became. Legacy waitlist rows are only read for absorption. */
  rsvp: Rsvp;
  /** True only when this write added one confirmed place, not for a repeated `in`. */
  becameConfirmed: boolean;
  /** Side effects to act on *after* the transaction commits: pushes, mostly. */
  effects: MatchEffect[];
  promotedPlayerIds: string[];
  hostTransferredTo: string | null;
};

export function shouldReleaseRoles(rsvp: Rsvp): boolean {
  return rsvp === "out" || rsvp === "waitlist";
}

export function isEligibleForWaitlistPromotion(player: {
  rsvp: Rsvp;
  isVerified: boolean;
}): boolean {
  return player.rsvp === "waitlist" && player.isVerified;
}

/**
 * The RSVP write path.
 *
 * Everything happens inside one transaction holding a lock on the match row, because
 * the interesting question — "did this tap lock the match?" — can only be answered
 * correctly if nobody else is writing at the same time. The shape is deliberately:
 *
 *     lock → read facts → derive status BEFORE → write → re-read → derive status AFTER
 *
 * and the effects fall out of comparing the two. Nothing decides "we just locked" by
 * checking a count itself; that's how you get two announcements.
 */
export async function setRsvp(
  db: Db,
  args: {
    matchId: string;
    userId: string;
    requested: Extract<Rsvp, "in" | "conditional" | "out">;
    squadId?: string;
    arrangedArrivalAt?: string | null;
    transferNomineeId?: string | null;
    /** Dedicated transfer: userId is the actor; the locked current host is withdrawn. */
    transferCurrentHost?: boolean;
    now?: Date;
  },
): Promise<SetRsvpResult> {
  const requestedAt = args.now ?? new Date();

  const result = await db.transaction(async (tx) => {
    const before = await loadMatchForUpdate(tx, args.matchId);
    // Dedicated transfer must not outlive its action window while waiting for the lock.
    const now = args.transferCurrentHost ? args.now ?? new Date() : requestedAt;
    const [match] = await tx.select({
      hostId: matches.hostId,
      organizerUserId: matches.organizerUserId,
      squadId: matches.squadId,
      homeSquadAcceptedAt: matches.homeSquadAcceptedAt,
      homeSquadDeclinedAt: matches.homeSquadDeclinedAt,
      awaySquadId: matches.awaySquadId,
      awaySquadAcceptedAt: matches.awaySquadAcceptedAt,
      awaySquadDeclinedAt: matches.awaySquadDeclinedAt,
      cancelledAt: matches.cancelledAt,
      kickoffAt: matches.kickoffAt,
      lockedAt: matches.lockedAt,
    }).from(matches)
      .where(eq(matches.id, args.matchId));
    if (!match) throw new ApiError("not_found", "Match not found");
    if (match.organizerUserId === args.userId || match.organizerUserId === match.hostId && args.transferCurrentHost) {
      throw new ApiError("forbidden", "The organiser cannot join the match roster");
    }
    if (args.transferCurrentHost) {
      if (args.requested !== "out") {
        throw new ApiError("validation_failed", "Host transfer requires withdrawing the current host");
      }
      const authority = await loadSquadMatchAuthority(tx, match, args.userId, now);
      if (!canInitiateHostTransfer(match, args.userId, authority)) {
        throw new ApiError("forbidden", "Only the current host or a home controller can transfer this match");
      }
    }
    const subjectUserId = args.transferCurrentHost ? match.hostId : args.userId;
    const actorPayload = args.transferCurrentHost ? { actorUserId: args.userId } : {};
    const statusBefore = deriveStatus(before.facts, before.players, before.roles, now);

    const existing = before.players.find((p) => p.userId === subjectUserId);
    let rosterSquadId: string | null = null;
    if (match.awaySquadId !== null) {
      if (existing?.squadId && args.squadId && existing.squadId !== args.squadId) {
        throw new ApiError("validation_failed", "An existing roster side cannot be changed");
      }
      const membershipSquadIds = existing?.squadId &&
        (countsAsConfirmed(existing) || !rsvpCountsAsConfirmed(args.requested))
        ? [existing.squadId]
        : await activeMembershipSquadIds(tx, subjectUserId, match);
      if (match.organizerUserId === null && match.hostId === subjectUserId && !membershipSquadIds.includes(match.squadId)) {
        membershipSquadIds.push(match.squadId);
      }
      rosterSquadId = resolveRosterSideOrThrow({
        match,
        requestedSquadId: existing?.squadId ?? args.squadId,
        availableSquadIds: membershipSquadIds,
        unavailableCode: "not_found",
      });
    } else {
      rosterSquadId = resolveRosterSideOrThrow({
        match,
        requestedSquadId: args.squadId,
        availableSquadIds: [],
      });
    }
    if (
      match.awaySquadId === null &&
      (!existing || !countsAsConfirmed(existing)) &&
      match.hostId !== subjectUserId
    ) {
      const [membership] = await tx
        .select({ id: squadMembers.id })
        .from(squadMembers)
        .where(and(
          eq(squadMembers.squadId, match.squadId),
          eq(squadMembers.userId, subjectUserId),
        ));
      if (!membership) {
        // Match reads use not_found for the same viewer: admitting that the id is valid here
        // would reopen the privacy boundary through a write endpoint. A former member with an
        // accepted commitment may still adjust or withdraw it, but an old `out` row is not a
        // standing invitation to rejoin without squad membership.
        throw new ApiError("not_found", "Match not found");
      }
    }
    const decision = decideRsvp(
      before.facts,
      before.players,
      args.requested,
      now,
      { isExistingConfirmed: existing ? countsAsConfirmed(existing) : false },
    );

    if (!decision.allowed) {
      throw new ApiError(decision.reason, `Cannot RSVP: ${decision.reason}`);
    }
    const eta = args.arrangedArrivalAt === undefined ? existing?.arrangedArrivalAt ?? null
      : args.arrangedArrivalAt === null ? null : new Date(args.arrangedArrivalAt);
    if (args.arrangedArrivalAt != null && (args.requested !== "in" || !validArrangedArrival(match.kickoffAt, now, eta!))) {
      throw new ApiError("validation_failed", "Choose an arrival after kickoff, within the game, at least 30 minutes before kickoff");
    }
    if (args.arrangedArrivalAt === null && existing?.arrangedArrivalAt && now.getTime() > match.kickoffAt.getTime() - 30 * 60_000) {
      throw new ApiError("validation_failed", "The arranged arrival is fixed 30 minutes before kickoff");
    }
    const resetCommitment = resetsArrivalCommitment(decision.rsvp, match.kickoffAt, now);
    const firstCommittedAt = resetCommitment ? null : existing?.firstCommittedAt ?? (rsvpCountsAsConfirmed(decision.rsvp)
      && (!existing || existing.commitmentTracked || now < match.kickoffAt) ? now : null);
    const arrangedArrivalAt = decision.rsvp === "in" ? eta : null;
    const walkIn = firstCommittedAt != null && firstCommittedAt >= match.kickoffAt && decision.rsvp === "in";
    const checkedInAt = existing?.checkedInAt ?? (walkIn ? now : null);
    const plan = { firstCommittedAt, arrangedArrivalAt };
    const arrival = walkIn && !existing?.checkedInAt ? { checkedInAt: now, attendance: arrivalAttendance(plan, match.kickoffAt, now) } : {};
    const becameConfirmed = (!existing || !countsAsConfirmed(existing)) &&
      countsAsConfirmed({ rsvp: decision.rsvp, isVerified: true, arrangedArrivalAt, checkedInAt });

    if (existing) {
      await tx
        .update(matchPlayers)
        .set({
          rsvp: decision.rsvp,
          rsvpAt: now,
          firstCommittedAt, commitmentTracked: existing.commitmentTracked || firstCommittedAt != null || resetCommitment,
          arrangedArrivalAt, ...arrival,
          ...(arrangedArrivalAt && !checkedInAt ? { team: null, lineupPosition: null, lineupOrdinal: null } : {}),
          ...(existing.squadId === null && rosterSquadId !== null ? { squadId: rosterSquadId } : {}),
          updatedAt: now,
        })
        .where(eq(matchPlayers.id, existing.id));
    } else {
      await tx.insert(matchPlayers).values({
        matchId: args.matchId,
        userId: subjectUserId,
        rsvp: decision.rsvp,
        rsvpAt: now,
        firstCommittedAt, commitmentTracked: true, arrangedArrivalAt, ...arrival,
        source: "app",
        isVerified: true,
        squadId: rosterSquadId,
      });
    }

    if (shouldReleaseRoles(decision.rsvp)) {
      const releasedRoles = await tx
        .update(matchRoles)
        .set({ claimedBy: null, claimedAt: null })
        .where(and(
          eq(matchRoles.matchId, args.matchId),
          eq(matchRoles.claimedBy, subjectUserId),
        ))
        .returning({ kind: matchRoles.kind });
      for (const role of releasedRoles) {
        await recordEvent(tx, {
          kind: "role.released",
          matchId: args.matchId,
          userId: subjectUserId,
          payload: { kind: role.kind, reason: `rsvp.${decision.rsvp}`, ...actorPayload },
        });
      }
    }

    await recordEvent(tx, {
      kind: `rsvp.${decision.rsvp}`,
      createdAt: now,
      matchId: args.matchId,
      userId: subjectUserId,
      payload: { requested: args.requested, granted: decision.rsvp, squadId: rosterSquadId, ...actorPayload },
    });

    const promotedPlayerIds = await promoteFromWaitlist(tx, args.matchId, now);

    // Re-read rather than patching the in-memory list: the promotion above may have
    // changed the count, and deriving from stale facts is exactly the bug this
    // structure exists to prevent.
    const after = await loadMatchForUpdate(tx, args.matchId);
    const statusAfter = deriveStatus(after.facts, after.players, after.roles, now);
    const activeHomeMemberIds = match.awaySquadId === null
      ? null
      : new Set((await tx.select({ userId: squadMembers.userId }).from(squadMembers).where(
          eq(squadMembers.squadId, match.squadId),
        )).map((membership) => membership.userId));
    const hostTransferredTo = decision.rsvp === "out" && match.hostId === subjectUserId
      ? await transferHostLocked(tx, {
          matchId: args.matchId,
          currentHostId: subjectUserId,
          ...(args.transferCurrentHost ? { actorUserId: args.userId } : {}),
          candidates: match.awaySquadId === null
            ? after.players
            : after.players.filter((player) =>
                player.squadId === match.squadId &&
                player.userId !== null &&
                activeHomeMemberIds?.has(player.userId)),
          nomineeId: args.transferNomineeId ?? null,
          confirmedOnly: true,
          checkedInOnly: false,
          trigger: "rsvp_out",
          now,
        })
      : null;

    await applyStatusTransition(tx, {
      matchId: args.matchId,
      statusBefore,
      lockedAtBefore: before.facts.lockedAt,
      statusAfter,
      after,
      now,
    });

    // Converting conditionals cannot change the derived status — a conditional pledge
    // already counted toward the threshold — so statusAfter stands.
    return {
      statusBefore,
      statusAfter,
      rsvp: decision.rsvp,
      becameConfirmed,
      effects: effectsOfTransition(statusBefore, statusAfter),
      promotedPlayerIds,
      hostTransferredTo,
    };
  });
  if (isLockEffect(result.effects)) {
    await notifyMatchLocked(db, bestEffortApnsSender(), args.matchId);
    // CV-137. `applyStatusTransition`'s lock branch runs `generateAutomaticLineupOnLock`
    // unconditionally; this is that generation's own notification, self-gated on `auto` mode.
    await notifyLineupFinalized(db, bestEffortApnsSender(), args.matchId);
  }
  if (result.hostTransferredTo) {
    await notifyHostTransferred(
      db,
      bestEffortApnsSender(),
      args.matchId,
      result.hostTransferredTo,
      "the previous host dropped out",
    );
  }
  if (result.becameConfirmed) {
    await notifyNearTargetProgress(db, bestEffortApnsSender(), {
      matchId: args.matchId,
      userId: args.userId,
      now: requestedAt,
    }).catch(() => undefined);
  }
  return result;
}

export function dropHostAndTransfer(
  db: Db,
  // hostId is the authenticated actor (the existing route/service parameter name).
  args: { matchId: string; hostId: string; nomineeId: string | null; now?: Date },
): Promise<SetRsvpResult> {
  return setRsvp(db, {
    matchId: args.matchId,
    userId: args.hostId,
    requested: "out",
    transferNomineeId: args.nomineeId,
    transferCurrentHost: true,
    now: args.now,
  });
}

/**
 * Absorbs legacy verified waitlist rows into the bench, oldest first for deterministic events.
 * `rsvpAt` is deliberately preserved: it decides who starts and who moves up within that squad.
 */
export async function promoteFromWaitlist(
  tx: DbLike,
  matchId: string,
  now: Date,
): Promise<string[]> {
  const loaded = await loadMatchForUpdate(tx, matchId);
  const waiting = loaded.players
    .filter(isEligibleForWaitlistPromotion)
    .sort((a, b) => a.rsvpAt.getTime() - b.rsvpAt.getTime());

  const promoted: string[] = [];
  for (const player of waiting) {
    await tx
      .update(matchPlayers)
      .set({ rsvp: "in", updatedAt: now })
      .where(eq(matchPlayers.id, player.id));
    await recordEvent(tx, {
      kind: "rsvp.promoted",
      matchId,
      userId: player.userId,
    });
    promoted.push(player.id);
  }

  return promoted;
}
