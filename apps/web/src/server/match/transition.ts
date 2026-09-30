import { and, eq } from "drizzle-orm";
import { matchPlayers, matches } from "@campus-ball/db";
import type { MatchStatus } from "@campus-ball/shared";
import {
  generateAutomaticLineupOnLock,
  refreshProvisionalAutomaticLineup,
} from "../lineup/service";
import { lockSnapshotPayload } from "./attendance";
import { recordEvent, type DbLike, type LoadedMatch } from "./repository";
import { countsAsConfirmed, shouldConvertConditionals } from "./state";

/**
 * Everything that must happen when a match's derived status changes, in one place.
 *
 * **This existed four times and no two copies agreed.** Every write path that can move a
 * match — `setRsvp`, `roleWrite`, `approveGuest`, `claimShadowProfiles` — ended with a
 * hand-written version of the same block, and the differences were silent:
 *
 * | site | conditionals | `lockedAt` | `match.locked` | `match.at_risk` |
 * |---|---|---|---|---|
 * | `setRsvp` | yes | yes | yes | yes |
 * | `roleWrite` | yes | yes | yes | yes |
 * | `approveGuest` | yes | yes | yes | **no** |
 * | `claimShadowProfiles` | **no** | **no** | **no** | yes |
 *
 * `claimShadowProfiles` is the serious one: it wrote `status` without ever stamping
 * `lockedAt`. Since `deriveStatus` distinguishes FILLING from AT_RISK purely by whether
 * `lockedAt` is set, a match that locked through that path would later drop below its
 * threshold and read as *filling* — "not there yet" instead of "was on, now isn't" — so
 * the squad would never be told the game was in trouble. `adjudicateNoShows` would also
 * skip it with `never_locked`, meaning no attendance would be recorded for a match that
 * really did lock. `approveGuest`'s missing `at_risk` is unreachable today, because
 * approving a guest can only raise the confirmed count, but it was one refactor away from
 * mattering.
 *
 * This is the transcribe-the-rule failure the board catalogues for client mirrors —
 * CV-33 and CV-34 — sitting in the server, where nothing was watching for it because both
 * sides of the comparison were ours.
 *
 * ## Why the whole thing, rather than a helper each
 *
 * The lock branch and the at-risk branch are not independent. `lockedAt` is written only
 * inside the lock branch, and the at-risk branch is *read* from `lockedAt` on the next
 * load — so a caller that takes one and forgets the other produces a match whose stored
 * status and stored history disagree. Splitting them is what let the copies diverge.
 *
 * `lockedAt` records the **first** successful assurance threshold and is never rewritten:
 * a later at_risk -> locked recovery announces again but must not claim the match locked
 * for the first time just now.
 */
export type StatusTransitionPlan = {
  /** Always written. The stored `status` is a cached projection of the derived value. */
  status: MatchStatus;
  /**
   * Non-null exactly when this write is the one that locks the match. Carries the
   * `lockedAt` to store, which is the *existing* stamp when there is one — a recovery from
   * at_risk announces again but must not claim the match locked for the first time now.
   */
  lock: { lockedAt: Date } | null;
  announceAtRisk: boolean;
};

/**
 * The decision, separated from the SQL that carries it out.
 *
 * **This split is the reason the bug above was invisible.** The transition had no runnable
 * test at all: `verify-lock-race.test.ts` is the only thing that exercises it and it lives
 * in `apps/web/scripts/`, which is in no vitest project, so it never runs. Removing the
 * `?? now` that stamps `lockedAt` on a first lock — the single line the whole FILLING /
 * AT_RISK distinction rests on — left all 619 tests passing.
 *
 * A hand-written fake `Db` is the wrong answer to that, for the reason the board gives:
 * `qstash/**` had mocks that agreed with every mistake for months. So this follows the
 * pattern the board endorses instead — the one `deriveStatus` and `decideRsvp` already
 * use, and the one CB-28's leave transaction is briefed to use. The decision is a pure
 * function over facts and is tested exhaustively over every status pair; the transaction
 * below only applies it. What remains untested is the SQL itself, which is what the pglite
 * harness on `claude-new/cb-14-apns-sender` is for and is not reachable from this worktree.
 */
export function planStatusTransition(args: {
  statusBefore: MatchStatus;
  statusAfter: MatchStatus;
  /** `lockedAt` as it was *before* this write. */
  lockedAtBefore: Date | null;
  now: Date;
}): StatusTransitionPlan {
  return {
    status: args.statusAfter,
    lock: shouldConvertConditionals(args.statusBefore, args.statusAfter)
      ? { lockedAt: args.lockedAtBefore ?? args.now }
      : null,
    announceAtRisk: args.statusAfter === "at_risk" && args.statusBefore !== "at_risk",
  };
}

export async function applyStatusTransition(
  tx: DbLike,
  args: {
    matchId: string;
    statusBefore: MatchStatus;
    /** `lockedAt` as it was *before* this write, so a recovery does not rewrite history. */
    lockedAtBefore: Date | null;
    statusAfter: MatchStatus;
    /**
     * The match re-read after the write. Taken whole rather than as a list of ids so a
     * caller cannot pass the wrong id space: the lock snapshot holds `matchPlayers.id`,
     * not `userId`, and `selectNoShowCandidates` compares against the same.
     */
    after: LoadedMatch;
    now: Date;
  },
): Promise<void> {
  const plan = planStatusTransition(args);

  if (plan.lock) {
    // The moment "I'm in if we hit 10" is answered: enough others did.
    await tx
      .update(matchPlayers)
      .set({ rsvp: "in", updatedAt: args.now })
      .where(and(
        eq(matchPlayers.matchId, args.matchId),
        eq(matchPlayers.rsvp, "conditional"),
      ));

    await tx
      .update(matches)
      .set({
        status: plan.status,
        lockedAt: plan.lock.lockedAt,
        updatedAt: args.now,
      })
      .where(eq(matches.id, args.matchId));

    await recordEvent(tx, {
      kind: "match.locked",
      matchId: args.matchId,
      payload: lockSnapshotPayload(
        args.after.players.filter(countsAsConfirmed).map((player) => player.id),
      ),
    });

    // `auto` is part of the lock transition, not follow-up work. If generation fails,
    // the surrounding transaction rolls back the lock and its attendance conversion too.
    await generateAutomaticLineupOnLock(tx, args.matchId, args.now);
    // A hand-arranged ordinary lineup is not owned by the automatic lock generator, but its
    // pitch still grows with the confirmed roster. The refresh is a no-op when auto generation
    // already stored the current roster snapshot.
    await refreshProvisionalAutomaticLineup(tx, args.matchId, args.now);
  } else {
    await tx
      .update(matches)
      .set({ status: plan.status, updatedAt: args.now })
      .where(eq(matches.id, args.matchId));

    // Auto mode starts a provisional proposal with the first confirmation and follows every
    // unlocked roster change. A manually started ordinary lineup follows the same path.
    await refreshProvisionalAutomaticLineup(tx, args.matchId, args.now);
  }

  if (plan.announceAtRisk) {
    await recordEvent(tx, { kind: "match.at_risk", matchId: args.matchId });
  }
}
