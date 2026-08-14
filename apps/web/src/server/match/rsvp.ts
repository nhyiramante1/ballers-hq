import { and, eq } from "drizzle-orm";
import { matchPlayers, matchRoles, matches } from "@campus-ball/db";
import type { Db } from "@campus-ball/db";
import type { MatchStatus, Rsvp } from "@campus-ball/shared";
import { ApiError } from "../errors";
import { lockSnapshotPayload } from "./attendance";
import { transferHostLocked } from "./host";
import { loadMatchForUpdate, recordEvent, type DbLike } from "./repository";
import {
  countsAsConfirmed,
  decideRsvp,
  deriveStatus,
  effectsOfTransition,
  shouldConvertConditionals,
  type MatchEffect,
} from "./state";

export type SetRsvpResult = {
  statusBefore: MatchStatus;
  statusAfter: MatchStatus;
  /** What the RSVP actually became — `in` may come back as `waitlist` on a full match. */
  rsvp: Rsvp;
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
    transferNomineeId?: string | null;
    mustBeHost?: boolean;
    now?: Date;
  },
): Promise<SetRsvpResult> {
  const now = args.now ?? new Date();

  return db.transaction(async (tx) => {
    const before = await loadMatchForUpdate(tx, args.matchId);
    const [match] = await tx.select({ hostId: matches.hostId }).from(matches)
      .where(eq(matches.id, args.matchId));
    if (!match) throw new ApiError("not_found", "Match not found");
    if (args.mustBeHost && match.hostId !== args.userId) {
      throw new ApiError("forbidden", "Only the current host can transfer this match");
    }
    const statusBefore = deriveStatus(before.facts, before.players, before.roles, now);

    const existing = before.players.find((p) => p.userId === args.userId);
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

    if (existing) {
      await tx
        .update(matchPlayers)
        .set({ rsvp: decision.rsvp, rsvpAt: now, updatedAt: now })
        .where(eq(matchPlayers.id, existing.id));
    } else {
      await tx.insert(matchPlayers).values({
        matchId: args.matchId,
        userId: args.userId,
        rsvp: decision.rsvp,
        rsvpAt: now,
        source: "app",
        isVerified: true,
      });
    }

    if (shouldReleaseRoles(decision.rsvp)) {
      const releasedRoles = await tx
        .update(matchRoles)
        .set({ claimedBy: null, claimedAt: null })
        .where(and(
          eq(matchRoles.matchId, args.matchId),
          eq(matchRoles.claimedBy, args.userId),
        ))
        .returning({ kind: matchRoles.kind });
      for (const role of releasedRoles) {
        await recordEvent(tx, {
          kind: "role.released",
          matchId: args.matchId,
          userId: args.userId,
          payload: { kind: role.kind, reason: `rsvp.${decision.rsvp}` },
        });
      }
    }

    await recordEvent(tx, {
      kind: `rsvp.${decision.rsvp}`,
      matchId: args.matchId,
      userId: args.userId,
      payload: { requested: args.requested, granted: decision.rsvp },
    });

    const promotedPlayerIds = await promoteFromWaitlist(tx, args.matchId, now);

    // Re-read rather than patching the in-memory list: the promotion above may have
    // changed the count, and deriving from stale facts is exactly the bug this
    // structure exists to prevent.
    const after = await loadMatchForUpdate(tx, args.matchId);
    const statusAfter = deriveStatus(after.facts, after.players, after.roles, now);
    const hostTransferredTo = decision.rsvp === "out" && match.hostId === args.userId
      ? await transferHostLocked(tx, {
          matchId: args.matchId,
          currentHostId: args.userId,
          candidates: after.players,
          nomineeId: args.transferNomineeId ?? null,
          confirmedOnly: true,
          checkedInOnly: false,
          trigger: "rsvp_out",
          now,
        })
      : null;

    if (shouldConvertConditionals(statusBefore, statusAfter)) {
      // The moment "I'm in if we hit 10" is answered: enough others did.
      await tx
        .update(matchPlayers)
        .set({ rsvp: "in", updatedAt: now })
        .where(
          and(
            eq(matchPlayers.matchId, args.matchId),
            eq(matchPlayers.rsvp, "conditional"),
          ),
        );

      await tx
        .update(matches)
        // `lockedAt` records the first successful assurance threshold. A later
        // at-risk -> locked recovery announces again but must not rewrite history.
        .set({
          lockedAt: before.facts.lockedAt ?? now,
          status: statusAfter,
          updatedAt: now,
        })
        .where(eq(matches.id, args.matchId));

      await recordEvent(tx, {
        kind: "match.locked",
        matchId: args.matchId,
        payload: lockSnapshotPayload(after.players.filter(countsAsConfirmed).map((player) => player.id)),
      });
    } else {
      await tx
        .update(matches)
        .set({ status: statusAfter, updatedAt: now })
        .where(eq(matches.id, args.matchId));
    }

    if (statusAfter === "at_risk" && statusBefore !== "at_risk") {
      await recordEvent(tx, { kind: "match.at_risk", matchId: args.matchId });
    }

    // Converting conditionals cannot change the derived status — a conditional pledge
    // already counted toward the threshold — so statusAfter stands.
    return {
      statusBefore,
      statusAfter,
      rsvp: decision.rsvp,
      effects: effectsOfTransition(statusBefore, statusAfter),
      promotedPlayerIds,
      hostTransferredTo,
    };
  });
}

export function dropHostAndTransfer(
  db: Db,
  args: { matchId: string; hostId: string; nomineeId: string | null; now?: Date },
): Promise<SetRsvpResult> {
  return setRsvp(db, {
    matchId: args.matchId,
    userId: args.hostId,
    requested: "out",
    transferNomineeId: args.nomineeId,
    mustBeHost: true,
    now: args.now,
  });
}

/**
 * Fills spaces freed by a drop-out, oldest waitlist entry first.
 *
 * Promotion is automatic and immediate rather than an invitation to accept: a spot
 * that sits waiting for a reply is a spot that goes unfilled, and the person already
 * said they wanted in. They can drop out again if they've changed their mind.
 */
export async function promoteFromWaitlist(
  tx: DbLike,
  matchId: string,
  now: Date,
): Promise<string[]> {
  const loaded = await loadMatchForUpdate(tx, matchId);
  const max = loaded.facts.maxPlayers;
  if (max === null) return [];

  const confirmed = loaded.players.filter(countsAsConfirmed).length;
  let free = max - confirmed;
  if (free <= 0) return [];

  const waiting = loaded.players
    .filter(isEligibleForWaitlistPromotion)
    .sort((a, b) => a.rsvpAt.getTime() - b.rsvpAt.getTime());

  const promoted: string[] = [];
  for (const player of waiting) {
    if (free <= 0) break;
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
    free -= 1;
  }

  return promoted;
}
