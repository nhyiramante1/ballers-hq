import { describe, expect, it } from "vitest";

import { MATCH_STATUS, RSVP, type Attendance, type MatchStatus } from "../types";
import { ALL_MATCH_STATUSES, acceptsMatchActions, attendanceReview, rsvpBadge } from "./index";

describe("acceptsMatchActions", () => {
  /**
   * Stated as a `Record` so the compiler demands an answer for a status added later.
   * The value of this test is not the four names — it is that the four names cannot be
   * silently incomplete, which is exactly what the two literal arrays it replaced were.
   *
   * The check that the two *rules* agree lives in `apps/web`, bound to `decideRsvp`,
   * because this package cannot import the server.
   */
  const expected: Record<(typeof MATCH_STATUS)[number], boolean> = {
    draft: false,
    filling: true,
    locked: true,
    at_risk: true,
    live: true,
    completed: false,
    settled: false,
    cancelled: false,
  };

  it.each(MATCH_STATUS)("answers for %s", (status) => {
    expect(acceptsMatchActions(status)).toBe(expected[status]);
  });

  it("keeps live open, which is the status this rule exists to get right", () => {
    expect(acceptsMatchActions("live")).toBe(true);
  });

  it("covers every status in the domain vocabulary, not a subset", () => {
    expect(ALL_MATCH_STATUSES).toEqual(MATCH_STATUS);
    expect(Object.keys(expected).sort()).toEqual([...MATCH_STATUS].sort());
  });
});

describe("rsvpBadge", () => {
  /**
   * Exhaustive over the domain vocabulary plus `null`, so an RSVP state added to `RSVP`
   * arrives here without anybody remembering. A missing case would render an empty badge —
   * worse than no badge, because it looks like a state rather than a gap.
   */
  it.each([...RSVP, null] as const)("gives %s a label and a tone", (rsvp) => {
    const badge = rsvpBadge(rsvp);
    expect(badge.label.length).toBeGreaterThan(0);
    expect(badge.tone.length).toBeGreaterThan(0);
  });

  /**
   * The ladder's load-bearing claims, as assertions rather than as a docblock.
   */
  it("nudges exactly one state, and it is the unanswered one", () => {
    const nudging = [...RSVP, null].filter((rsvp) => rsvpBadge(rsvp).nudge);
    expect(nudging).toEqual([null]);
  });

  it("never gives a waitlisted viewer the same tone as somebody who is in", () => {
    // They hold no place. Sharing `in`'s tone would claim one for them, which is the
    // manufactured confidence this product exists to remove.
    expect(rsvpBadge("waitlist").tone).not.toBe(rsvpBadge("in").tone);
  });

  it("gives every state a distinct tone, so the ladder has five rungs and not three", () => {
    const tones = [...RSVP, null].map((rsvp) => rsvpBadge(rsvp).tone);
    expect(new Set(tones).size).toBe(tones.length);
  });
});

/**
 * CV-35 — the record of what happened, and the vouch that corrects it.
 *
 * The permission itself is `canVouchForPlayer`, bound to `decideVouch` by an agreement test
 * in `apps/web`. What is tested here is what this function adds on top: which players become
 * rows, what the aggregate says, and that the arguments handed to the shared rule are the
 * right ones — the last being where a mirror usually fails, since passing `hasCheckedIn`
 * where `isHost` belongs type-checks perfectly.
 */
describe("attendanceReview", () => {
  const VIEWER = "user-me";

  type TestPlayer = { id: string; userId: string | null; attendance: Attendance };
  const player = (overrides: Partial<TestPlayer> = {}): TestPlayer =>
    ({ id: "row-1", userId: "user-1", attendance: "unknown", ...overrides });

  const absent = player({ id: "row-absent", userId: "user-absent", attendance: "no_show" });
  const played = player({ id: "row-played", userId: "user-played", attendance: "present" });

  const review = (
    status: MatchStatus,
    players: TestPlayer[],
    viewer: { isHost?: boolean; hasCheckedIn?: boolean } = {},
    viewerId: string | null = VIEWER,
  ) => attendanceReview({
    status,
    players,
    isHost: viewer.isHost ?? false,
    hasCheckedIn: viewer.hasCheckedIn ?? false,
    viewerId,
  });

  it("is silent on every match that has not been played out", () => {
    // Not merely "not yet": on `cancelled` there is no attendance to review at all, and
    // rendering an empty record over a match nobody played implies one was taken.
    for (const status of ["draft", "filling", "locked", "at_risk", "live", "cancelled"] as const) {
      expect(review(status, [played, absent])).toBeNull();
    }
  });

  it("rows only the players who were actually marked, and counts the rest", () => {
    const result = review("completed", [played, absent, player({ id: "row-unknown" })]);

    // A column of "Unknown" against a name states a verdict nobody reached. A match that
    // never locked leaves *every* player here, which is the case this protects.
    expect(result?.rows.map((row) => row.player.id)).toEqual(["row-played", "row-absent"]);
    expect(result?.unrecorded).toBe(1);
  });

  it("keeps roster order rather than sorting absences to the top", () => {
    // The owner's 2026-08-13 ruling, applied here: ordering by outcome rebuilds the
    // "SOMETIMES MISSES" ranking with the heading removed. The aggregate names nobody.
    expect(review("completed", [absent, played])?.rows.map((row) => row.player.id))
      .toEqual(["row-absent", "row-played"]);
  });

  it("states no aggregate at all when nothing was recorded", () => {
    const result = review("completed", [player()]);
    expect(result).not.toBeNull();
    expect(result?.rows).toEqual([]);
    expect(result?.summary).toBeNull();
  });

  it("does not print a zero against the outcome that did not happen", () => {
    expect(review("completed", [played, player({ id: "row-late", attendance: "late" })])?.summary)
      .toBe("2 played");
    expect(review("completed", [played, absent])?.summary).toBe("1 played · 1 marked absent");
  });

  it("offers the host the correction, and only on the mark that needs it", () => {
    const rows = review("completed", [played, absent], { isHost: true })?.rows ?? [];
    expect(rows.find((row) => row.player.id === "row-absent")?.canVouch).toBe(true);
    // `present` is not a defect to correct, and `decideVouch` would treat it as a no-op.
    expect(rows.find((row) => row.player.id === "row-played")?.canVouch).toBe(false);
  });

  it("lets a checked-in player vouch, and a signed-in bystander not", () => {
    expect(review("completed", [absent], { hasCheckedIn: true })?.rows[0]?.canVouch).toBe(true);
    expect(review("completed", [absent], { hasCheckedIn: false })?.rows[0]?.canVouch).toBe(false);
  });

  it("never offers a vouch for yourself", () => {
    // Host *and* checked in, so both standing tests pass and only `isSelf` can refuse it.
    const self = player({ id: "row-self", userId: VIEWER, attendance: "no_show" });
    expect(review("completed", [self], { isHost: true, hasCheckedIn: true })?.rows[0]?.canVouch).toBe(false);
  });

  it("does not mistake an accountless player for the viewer", () => {
    /**
     * The trap this guards: `player.userId` is null for a `host_added` row, and `viewerId`
     * is null until the viewer's identity loads, so a bare `===` makes them the same person
     * and withdraws the control from the host who added them. Two nulls, one row, and it
     * type-checks.
     */
    const guest = player({ id: "row-guest", userId: null, attendance: "no_show" });
    expect(review("completed", [guest], { isHost: true }, null)?.rows[0]?.canVouch).toBe(true);
  });

  it("closes the record once the match settles", () => {
    const result = review("settled", [absent], { isHost: true, hasCheckedIn: true });

    // The rows survive — what happened stays readable — but nothing is correctable, which
    // is what `decideVouch` answers with `rsvp_closed` on a settled match.
    expect(result?.rows).toHaveLength(1);
    expect(result?.isOpen).toBe(false);
    expect(result?.rows[0]?.canVouch).toBe(false);
  });

  it("marks the absence for the screen to colour, and nothing else", () => {
    const rows = review("completed", [played, absent])?.rows ?? [];
    expect(rows.map((row) => row.tone)).toEqual(["default", "warning"]);
    expect(rows.map((row) => row.label)).toEqual(["Played", "Marked absent"]);
  });
});
