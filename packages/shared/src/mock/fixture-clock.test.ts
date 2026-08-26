import { describe, expect, it } from "vitest";
import { createFixtureState, createReviewFixtureState, FIXTURE_ANCHOR } from "./index";

/**
 * CB-29. The demo world used to be five hardcoded instants, and on 2026-08-15 the first of
 * them went into the past — so mock mode rendered a "next match" that had already kicked
 * off, permanently, because a fixed date only ever recedes.
 *
 * **These assert the property, not the dates.** Pinning the new instants would rebuild the
 * thing that broke: a test that says "the kickoff is 2026-08-15T20:00Z" passes right up
 * until the day it matters and then fails for the wrong reason. What has to stay true is
 * relational — the first kickoff is ahead of the anchor, and history is behind it.
 */
describe("fixture clock", () => {
  it("puts the first kickoff ahead of whatever anchor it is given", () => {
    for (const anchor of [
      FIXTURE_ANCHOR,
      new Date("2027-03-01T09:00:00.000Z"),
      new Date("2031-11-20T23:45:00.000Z"),
    ]) {
      const state = createFixtureState(anchor);
      const kickoffs = state.matches.map((match) => new Date(match.kickoffAt).getTime());

      expect(Math.min(...kickoffs)).toBeGreaterThan(anchor.getTime());
      expect(state.now.getTime()).toBe(anchor.getTime());
    }
  });

  it("keeps every played match behind the anchor", () => {
    const anchor = new Date("2029-06-04T12:00:00.000Z");
    const state = createFixtureState(anchor);

    // Reliability is computed over these; a history entry in the future would be a match
    // someone is recorded as having turned up to before it happened.
    const played = state.players.flatMap((player) => player.history);
    expect(played.length).toBeGreaterThan(0);
    for (const outcome of played) {
      expect(outcome.kickoffAt.getTime()).toBeLessThan(anchor.getTime());
    }
  });

  it("locks a match before its own kickoff", () => {
    const anchor = new Date("2028-01-09T06:00:00.000Z");
    const state = createFixtureState(anchor);

    /**
     * **`lockedAt` has to move *with* the anchor, and "before kickoff" does not say that.**
     * The first version of this test asserted only `lockedAt < kickoffAt`, and a
     * mutation-check caught it: restoring the old hardcoded `2026-08-12T14:00:00.000Z`
     * still passes against a 2028 kickoff, because a fossil is trivially earlier than
     * everything. That is precisely the trap CB-29's brief named — a match locked years
     * before it was played — and the assertion written to catch it could not.
     *
     * A week is the widest gap that is still a plausible demo state.
     */
    const WEEK = 7 * 24 * 60 * 60 * 1_000;
    const locked = state.matches.filter((match) => match.lockedAt !== null);
    expect(locked.length).toBeGreaterThan(0);
    for (const match of locked) {
      const lockedAt = new Date(match.lockedAt ?? "").getTime();
      const kickoffAt = new Date(match.kickoffAt).getTime();
      expect(lockedAt).toBeLessThan(kickoffAt);
      expect(kickoffAt - lockedAt).toBeLessThan(WEEK);
    }
  });

  /**
   * The compatibility guarantee that let this land without editing a single existing test:
   * called bare, the fixtures are exactly what they always were.
   */
  it("is unchanged when called with no anchor", () => {
    expect(createFixtureState()).toEqual(createFixtureState(FIXTURE_ANCHOR));
    expect(createFixtureState().now.toISOString()).toBe("2026-08-12T15:00:00.000Z");
  });

  it("gives the running review a visible squad switcher and full generated lineup", () => {
    const state = createReviewFixtureState(new Date("2028-01-09T06:00:00.000Z"));
    // The *locked* sheet specifically. This used to take the first match carrying a lineup at
    // all, which was the same thing right up until the soonest matches gained provisional ones —
    // then it silently started asserting about a different match than the one it describes.
    const generated = state.matches.find((match) =>
      match.lockedAt !== null && match.lineup.generated);

    expect(state.squads).toHaveLength(2);
    expect(generated?.players).toHaveLength(14);
    expect(generated?.players.every((player) => player.team !== null && player.lineupSlot !== null)).toBe(true);
  });

  /**
   * **The demo must not open on an empty pitch — owner's call 2026-08-26.** The two soonest
   * matches carried no lineup, so the first thing anybody browsing the demo saw on the app's best
   * screen was "Lineup not ready". Provisional rather than locked, because they are still filling
   * and a lineup before lock is a real product state.
   */
  it("opens the demo on a pitch with the squad on it", () => {
    const state = createReviewFixtureState(new Date("2028-01-09T06:00:00.000Z"));
    const soonest = [...state.matches]
      .sort((left, right) => left.kickoffAt.localeCompare(right.kickoffAt))[0];

    expect(soonest?.lineup.generated).toBe(true);
    // Provisional: a lineup, and no lock claiming the match is further along than it is.
    expect(soonest?.lockedAt).toBeNull();
    // The guest is deliberately unassigned — only verified players get a shirt.
    const verified = soonest?.players.filter((player) => player.isVerified) ?? [];
    expect(verified.length).toBeGreaterThan(0);
    expect(verified.every((player) => player.team !== null && player.lineupSlot !== null)).toBe(true);
  });
});
