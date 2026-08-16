import { MATCH_STATUS, type MatchStatus } from "@campus-ball/shared";
import { describe, expect, it } from "vitest";

import { planStatusTransition } from "./transition";
import { shouldConvertConditionals } from "./state";

const NOW = new Date("2026-08-20T19:00:00.000Z");
const EARLIER = new Date("2026-08-20T17:00:00.000Z");

const plan = (
  statusBefore: MatchStatus,
  statusAfter: MatchStatus,
  lockedAtBefore: Date | null = null,
) => planStatusTransition({ statusBefore, statusAfter, lockedAtBefore, now: NOW });

/**
 * The status transition had **no runnable test at all** before this file.
 *
 * `verify-lock-race.test.ts` is the only thing that exercised it, and it lives in
 * `apps/web/scripts/`, which is in no vitest project — so it runs only when somebody points
 * it at live Neon on purpose. The probe demonstrated the consequence rather than asserting
 * it: deleting the `?? now` that stamps `lockedAt` on a first lock left the entire suite of
 * 619 tests passing, and that one line is what separates "not there yet" from "was on, now
 * isn't" for every match in the system.
 *
 * Written against every ordered pair of statuses rather than the handful anybody thought
 * of. There are only 64, they are free, and the pairs nobody thinks of are where the four
 * hand-written copies of this block diverged from each other.
 */
describe("planStatusTransition", () => {
  const pairs = MATCH_STATUS.flatMap((before) =>
    MATCH_STATUS.map((after) => [before, after] as const),
  );

  it.each(pairs)("locks on %s -> %s exactly when the rule says to", (before, after) => {
    expect(plan(before, after).lock !== null).toBe(shouldConvertConditionals(before, after));
  });

  it.each(pairs)("always stores the status it was given: %s -> %s", (before, after) => {
    expect(plan(before, after).status).toBe(after);
  });

  /**
   * The line the mutation killed silently. A match reaching `locked` for the first time
   * must be stamped, or `deriveStatus` reports a later shortfall as FILLING rather than
   * AT_RISK, nobody is told the game is in trouble, and `adjudicateNoShows` skips the
   * match as `never_locked` — no attendance recorded for a ball that was really on.
   */
  it("stamps lockedAt with the current time on a first lock", () => {
    expect(plan("filling", "locked").lock).toEqual({ lockedAt: NOW });
  });

  /**
   * And the opposite error, which is just as wrong in the other direction: a recovery
   * announces the match is on again but must not claim it locked for the first time now.
   * Overwriting would move the threshold moment forward every time a match wobbled.
   */
  it("preserves the original lockedAt when a match recovers from at_risk", () => {
    expect(plan("at_risk", "locked", EARLIER).lock).toEqual({ lockedAt: EARLIER });
  });

  it("does not re-announce a lock that was already held", () => {
    expect(plan("locked", "locked", EARLIER).lock).toBeNull();
  });

  it.each(MATCH_STATUS.filter((status) => status !== "at_risk"))(
    "announces at_risk when arriving from %s",
    (before) => {
      expect(plan(before, "at_risk").announceAtRisk).toBe(true);
    },
  );

  it("announces at_risk once rather than on every write while at risk", () => {
    expect(plan("at_risk", "at_risk").announceAtRisk).toBe(false);
  });

  it.each(MATCH_STATUS.filter((status) => status !== "at_risk"))(
    "does not announce at_risk when the match ends up %s",
    (after) => {
      expect(plan("filling", after).announceAtRisk).toBe(false);
    },
  );
});
