import { describe, expect, it } from "vitest";

import { MATCH_STATUS, RSVP, type Attendance, type MatchStatus, type Rsvp } from "../types";
import {
  ALL_MATCH_STATUSES,
  acceptsMatchActions,
  attendanceReview,
  confirmedCount,
  countsAsConfirmed,
  guestsPendingCount,
  isPendingGuest,
  resolveSquadRosterSide,
  rsvpBadge,
  rsvpCountsAsConfirmed, matchRowBadge, canViewProfile } from "./index";

describe("resolveSquadRosterSide", () => {
  const accepted = {
    homeSquadId: "home",
    awaySquadId: "away",
    opponentStatus: "accepted" as const,
  };

  it("infers the only eligible membership but refuses a dual-member omission", () => {
    expect(resolveSquadRosterSide(accepted, undefined, ["away"]))
      .toEqual({ ok: true, squadId: "away" });
    expect(resolveSquadRosterSide(accepted, undefined, ["home", "away"]))
      .toEqual({ ok: false, reason: "ambiguous" });
  });

  it("keeps pending ingress on home and closes declined ingress", () => {
    expect(resolveSquadRosterSide({ ...accepted, opponentStatus: "pending" }, undefined, ["home"]))
      .toEqual({ ok: true, squadId: "home" });
    expect(resolveSquadRosterSide({ ...accepted, opponentStatus: "pending" }, "away", ["away"]))
      .toEqual({ ok: false, reason: "invalid" });
    expect(resolveSquadRosterSide({ ...accepted, opponentStatus: "declined" }, "home", ["home"]))
      .toEqual({ ok: false, reason: "closed" });
  });

  it("preserves the ordinary-match null boundary", () => {
    const ordinary = { homeSquadId: "home", awaySquadId: null, opponentStatus: null };
    expect(resolveSquadRosterSide(ordinary, undefined, [])).toEqual({ ok: true, squadId: null });
    expect(resolveSquadRosterSide(ordinary, "home", ["home"]))
      .toEqual({ ok: false, reason: "invalid" });
  });
});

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

describe("countsAsConfirmed and its parts", () => {
  /**
   * A `Record` over `RSVP` for the same reason `acceptsMatchActions` uses one: the value of
   * this test is not the two names that count, it is that the list cannot be silently
   * incomplete. An answer added to the vocabulary is a compile error here rather than a
   * quiet `false` that removes somebody from the count a match locks on.
   */
  const counts: Record<(typeof RSVP)[number], boolean> = {
    in: true,
    conditional: true,
    out: false,
    waitlist: false,
  };

  it.each(RSVP)("answers for %s", (rsvp) => {
    expect(rsvpCountsAsConfirmed(rsvp)).toBe(counts[rsvp]);
  });

  it("counts a conditional pledge, which is the assurance contract itself", () => {
    expect(rsvpCountsAsConfirmed("conditional")).toBe(true);
  });

  /**
   * Asserted separately from the table above because it is the one a future edit is most
   * likely to get wrong: a waitlisted player *did* say yes, so "has answered" and "holds a
   * place" look interchangeable until a full match reports twelve confirmed against a cap
   * of ten.
   */
  it("does not count a waitlisted player, who said yes but holds no place", () => {
    expect(rsvpCountsAsConfirmed("waitlist")).toBe(false);
    expect(countsAsConfirmed({ rsvp: "waitlist", isVerified: true })).toBe(false);
  });

  it("treats an unanswered viewer as not counting, without the caller guarding first", () => {
    expect(rsvpCountsAsConfirmed(null)).toBe(false);
    expect(rsvpCountsAsConfirmed(undefined)).toBe(false);
  });

  it.each(RSVP)("never counts an unverified %s, whatever they answered", (rsvp) => {
    expect(countsAsConfirmed({ rsvp, isVerified: false })).toBe(false);
  });

  it("counts a verified player exactly when their answer counts", () => {
    for (const rsvp of RSVP) {
      expect(countsAsConfirmed({ rsvp, isVerified: true })).toBe(rsvpCountsAsConfirmed(rsvp));
    }
  });
});

describe("isPendingGuest", () => {
  /**
   * The distinction this exists to hold: pending is the *complement over the answers that
   * count*, not "everybody who is not confirmed". Written as an explicit disagreement with
   * `!countsAsConfirmed` because that is the shortcut a later edit would reach for, and it
   * would fold an unverified `out` — somebody who declined — into the pending-guest count
   * that gates `assertPendingGuestCapacity`.
   */
  it("excludes an unverified player who said out or waitlist", () => {
    expect(isPendingGuest({ rsvp: "out", isVerified: false })).toBe(false);
    expect(isPendingGuest({ rsvp: "waitlist", isVerified: false })).toBe(false);
    expect(countsAsConfirmed({ rsvp: "out", isVerified: false })).toBe(false);
  });

  it("is a guest who asked to come and has not been approved", () => {
    expect(isPendingGuest({ rsvp: "in", isVerified: false })).toBe(true);
    expect(isPendingGuest({ rsvp: "conditional", isVerified: false })).toBe(true);
  });

  it("is never true of a verified player", () => {
    for (const rsvp of RSVP) {
      expect(isPendingGuest({ rsvp, isVerified: true })).toBe(false);
    }
  });
});

describe("confirmedCount and guestsPendingCount", () => {
  const roster = [
    { rsvp: "in", isVerified: true },
    { rsvp: "conditional", isVerified: true },
    { rsvp: "waitlist", isVerified: true },
    { rsvp: "out", isVerified: true },
    { rsvp: "in", isVerified: false },
    { rsvp: "out", isVerified: false },
  ] as const;

  it("counts the two who hold a place and neither of the others", () => {
    expect(confirmedCount(roster)).toBe(2);
  });

  it("reports the pending guest beside the headline and never inside it", () => {
    expect(guestsPendingCount(roster)).toBe(1);
    expect(confirmedCount(roster) + guestsPendingCount(roster)).toBeLessThan(roster.length);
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
    expect(rsvpBadge(null).label).toBe("You haven't answered");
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

  type TestPlayer = {
    id: string;
    userId: string | null;
    attendance: Attendance;
    canVouchAttendance?: boolean;
    canUndoAttendanceVouch?: boolean;
    attendanceVouchedBy?: { userId: string; displayName: string } | null;
  };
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

  it("mirrors the server-stated repair action and vouch author", () => {
    const serverProjected = player({
      id: "row-vouched",
      attendance: "present",
      canVouchAttendance: false,
      canUndoAttendanceVouch: true,
      attendanceVouchedBy: { userId: "voucher", displayName: "Ama" },
    });
    const row = review("completed", [serverProjected])?.rows[0];

    expect(row).toMatchObject({
      canVouch: false,
      canUndoVouch: true,
      vouchedBy: { userId: "voucher", displayName: "Ama" },
    });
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

describe("matchRowBadge", () => {
  const viewer = (over: Partial<{ rsvp: Rsvp | null; attendance: Attendance }> = {}) =>
    ({ rsvp: "in" as Rsvp | null, attendance: "unknown" as Attendance, ...over });

  /**
   * **The defect, found on a device.** A `completed` match in Recent read "You're in" — an
   * intention stated in the present tense about a game that had finished. It was never wrong out
   * loud until CV-52 gave finished matches somewhere to appear.
   */
  it("does not answer an RSVP question about a match that is over", () => {
    const badge = matchRowBadge({ status: "completed", viewer: viewer({ attendance: "present" }) });

    expect(badge?.label).toBe("Played");
    expect(badge?.label).not.toBe("You're in");
  });

  /**
   * **Silence now means exactly one thing — CV-78.** Before the viewer block carried
   * `attendance`, this covered three unrelated states: never answered, said out, and said in
   * without checking in. It now covers only a match whose attendance was never recorded.
   */
  it("says nothing only when the record genuinely has nothing to say", () => {
    expect(matchRowBadge({ status: "completed", viewer: viewer({ attendance: "unknown" }) })).toBeNull();
  });

  /**
   * **The owner's decision: "Played, or any of the three truthful alternatives."** Each states
   * what the record holds rather than what the person intended, and `no_show` is the one that
   * could not be said at all before — it was indistinguishable from unrecorded.
   */
  it.each([
    ["present", "Played", "in"],
    ["late", "Played · arrived late", "in"],
    ["no_show", "Marked absent", "out"],
  ] as const)("says %s as %s", (attendance, label, tone) => {
    const badge = matchRowBadge({ status: "completed", viewer: viewer({ attendance }) });

    expect(badge?.label).toBe(label);
    // Absence is not good news and must not be coloured as though it were.
    expect(badge?.tone).toBe(tone);
  });

  /** An RSVP of `out` no longer leaks into a finished row, whatever the record says. */
  it("never answers with the intent once the match is over", () => {
    for (const attendance of ["present", "no_show", "unknown"] as const) {
      const badge = matchRowBadge({ status: "completed", viewer: viewer({ rsvp: "out", attendance }) });

      expect(badge?.label).not.toBe("You're out");
    }
  });

  it("still answers the RSVP question while the match is ahead of you", () => {
    for (const status of ["filling", "locked", "live", "at_risk"] as const) {
      expect(matchRowBadge({ status, viewer: viewer({ rsvp: "in" }) })?.label).toBe("You're in");
    }
  });

  /** `cancelled` and `settled` are finished too — the rule keys on `isFinished`, not on one status. */
  it("treats every finished status the same way", () => {
    for (const status of ["settled", "cancelled"] as const) {
      expect(matchRowBadge({ status, viewer: viewer({ attendance: "present" }) })?.label).toBe("Played");
    }
  });
});

describe("canViewProfile", () => {
  /**
   * CV-82. A guest exists on a roster and nowhere else, so there is no profile to open and
   * `/api/players/[id]` would answer `not_found`. Offering the control would be offering a
   * refusal — the dead-control failure this codebase rejects.
   */
  it("refuses a guest, who has no account behind the name", () => {
    expect(canViewProfile({ userId: null })).toBe(false);
  });

  it("allows anybody with an account", () => {
    expect(canViewProfile({ userId: "user-1" })).toBe(true);
  });
});
