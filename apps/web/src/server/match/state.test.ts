import { describe, expect, it } from "vitest";
import {
  confirmedCount,
  countsAsConfirmed,
  decideRsvp,
  deriveStatus,
  effectsOfTransition,
  guestsPendingCount,
  meetsLockConditions,
  shouldConvertConditionals,
  unclaimedRequiredRoles,
  type MatchFacts,
  type PlayerFacts,
  type RoleFacts,
} from "./state";

const KICKOFF = new Date("2026-08-15T16:00:00Z");
const BEFORE = new Date("2026-08-15T12:00:00Z");
const DURING = new Date("2026-08-15T16:30:00Z");
const AFTER = new Date("2026-08-15T18:00:00Z");

function match(overrides: Partial<MatchFacts> = {}): MatchFacts {
  return {
    publishedAt: new Date("2026-08-14T10:00:00Z"),
    cancelledAt: null,
    lockedAt: null,
    kickoffAt: KICKOFF,
    durationMin: 90,
    minPlayers: 10,
    maxPlayers: null,
    ratingsRevealedAt: null,
    ...overrides,
  };
}

function players(count: number, overrides: Partial<PlayerFacts> = {}): PlayerFacts[] {
  return Array.from({ length: count }, () => ({
    rsvp: "in" as const,
    isVerified: true,
    ...overrides,
  }));
}

const ballClaimed: RoleFacts[] = [
  { kind: "ball", isRequired: true, claimedBy: "someone" },
];
const ballUnclaimed: RoleFacts[] = [
  { kind: "ball", isRequired: true, claimedBy: null },
];

describe("counting", () => {
  it("counts a conditional pledge toward the threshold", () => {
    expect(countsAsConfirmed({ rsvp: "conditional", isVerified: true })).toBe(true);
  });

  it("excludes an unverified guest from the confirmed count", () => {
    const squad = [...players(9), { rsvp: "in" as const, isVerified: false }];
    expect(confirmedCount(squad)).toBe(9);
    expect(guestsPendingCount(squad)).toBe(1);
  });

  it("excludes players who dropped out", () => {
    expect(confirmedCount([...players(5), ...players(2, { rsvp: "out" })])).toBe(5);
  });

  it("excludes waitlisted players from the confirmed count", () => {
    expect(confirmedCount(players(3, { rsvp: "waitlist" }))).toBe(0);
  });
});

describe("lock conditions", () => {
  it("does not lock on player count alone while a required role is unclaimed", () => {
    expect(meetsLockConditions(match(), players(11), ballUnclaimed)).toBe(false);
    expect(unclaimedRequiredRoles(ballUnclaimed)).toEqual(["ball"]);
  });

  it("locks when the threshold is met and required roles are claimed", () => {
    expect(meetsLockConditions(match(), players(10), ballClaimed)).toBe(true);
  });

  it("ignores unclaimed roles that are not required", () => {
    const optionalCones: RoleFacts[] = [
      ...ballClaimed,
      { kind: "cones", isRequired: false, claimedBy: null },
    ];
    expect(meetsLockConditions(match(), players(10), optionalCones)).toBe(true);
  });

  it("treats nine confirmed plus one pending guest as short", () => {
    const squad = [...players(9), { rsvp: "in" as const, isVerified: false }];
    expect(meetsLockConditions(match(), squad, ballClaimed)).toBe(false);
  });

  it("blocks a pending squad invitation even when the global threshold is met", () => {
    const facts = match({
      minPlayers: 2,
      homeSquadId: "home",
      awaySquadId: "away",
      awaySquadAcceptedAt: null,
    });
    expect(meetsLockConditions(facts, [
      ...players(1, { squadId: "home" }),
      ...players(1, { squadId: "away" }),
    ], ballClaimed)).toBe(false);
  });

  it("requires a confirmed player on each persisted side after acceptance", () => {
    const facts = match({
      minPlayers: 2,
      homeSquadId: "home",
      awaySquadId: "away",
      awaySquadAcceptedAt: BEFORE,
    });
    expect(meetsLockConditions(facts, players(2, { squadId: "home" }), ballClaimed)).toBe(false);
    expect(meetsLockConditions(facts, [
      ...players(1, { squadId: "home" }),
      ...players(1, { squadId: "away" }),
    ], ballClaimed)).toBe(true);
  });

  it("does not let an unverified away guest satisfy the side floor", () => {
    const facts = match({
      minPlayers: 2,
      homeSquadId: "home",
      awaySquadId: "away",
      awaySquadAcceptedAt: BEFORE,
    });
    expect(meetsLockConditions(facts, [
      ...players(2, { squadId: "home" }),
      { rsvp: "in", isVerified: false, squadId: "away" },
    ], ballClaimed)).toBe(false);
  });
});

describe("deriveStatus", () => {
  it("reports draft before publication", () => {
    expect(
      deriveStatus(match({ publishedAt: null }), players(10), ballClaimed, BEFORE),
    ).toBe("draft");
  });

  it("reports cancelled regardless of everything else", () => {
    const cancelled = match({ cancelledAt: BEFORE, lockedAt: BEFORE });
    expect(deriveStatus(cancelled, players(20), ballClaimed, BEFORE)).toBe("cancelled");
  });

  it("reports filling below the threshold when it has never locked", () => {
    expect(deriveStatus(match(), players(4), ballClaimed, BEFORE)).toBe("filling");
  });

  it("reports at_risk below the threshold once it has locked before", () => {
    const wasLocked = match({ lockedAt: BEFORE });
    expect(deriveStatus(wasLocked, players(9), ballClaimed, BEFORE)).toBe("at_risk");
  });

  it("distinguishes at_risk from filling only by whether it ever locked", () => {
    const never = deriveStatus(match(), players(9), ballClaimed, BEFORE);
    const once = deriveStatus(match({ lockedAt: BEFORE }), players(9), ballClaimed, BEFORE);
    expect([never, once]).toEqual(["filling", "at_risk"]);
  });

  it("returns to locked when a dropped player is replaced", () => {
    const wasLocked = match({ lockedAt: BEFORE });
    expect(deriveStatus(wasLocked, players(10), ballClaimed, BEFORE)).toBe("locked");
  });

  it("goes at_risk when the ball is released after locking", () => {
    const wasLocked = match({ lockedAt: BEFORE });
    expect(deriveStatus(wasLocked, players(12), ballUnclaimed, BEFORE)).toBe("at_risk");
  });

  it("is live after kickoff even if short of the threshold", () => {
    expect(deriveStatus(match(), players(6), ballClaimed, DURING)).toBe("live");
  });

  it("is completed after the final whistle", () => {
    expect(deriveStatus(match(), players(10), ballClaimed, AFTER)).toBe("completed");
  });

  it("is settled once ratings have been revealed", () => {
    const revealed = match({ ratingsRevealedAt: AFTER });
    expect(deriveStatus(revealed, players(10), ballClaimed, AFTER)).toBe("settled");
  });

  it("is idempotent — deriving twice from the same facts gives the same answer", () => {
    const facts = match({ lockedAt: BEFORE });
    const first = deriveStatus(facts, players(10), ballClaimed, BEFORE);
    const second = deriveStatus(facts, players(10), ballClaimed, BEFORE);
    expect(first).toBe(second);
  });
});

describe("decideRsvp", () => {
  const opts = { isExistingConfirmed: false };

  it("refuses on a cancelled match", () => {
    const result = decideRsvp(match({ cancelledAt: BEFORE }), [], "in", BEFORE, opts);
    expect(result).toEqual({ allowed: false, reason: "match_cancelled" });
  });

  it("refuses an RSVP on an unpublished draft", () => {
    expect(decideRsvp(match({ publishedAt: null }), [], "in", BEFORE, opts)).toEqual({
      allowed: false,
      reason: "rsvp_closed",
    });
  });

  it("refuses once the match is over", () => {
    const result = decideRsvp(match(), players(4), "in", AFTER, opts);
    expect(result).toEqual({ allowed: false, reason: "rsvp_closed" });
  });

  it("keeps an ordinary newcomer in when the pitch is full", () => {
    const full = match({ maxPlayers: 10 });
    const result = decideRsvp(full, players(10), "in", BEFORE, opts);
    expect(result).toEqual({ allowed: true, rsvp: "in" });
  });

  it("leaves the existing shared-capacity waitlist rule on squad matches", () => {
    const full = match({ maxPlayers: 10, homeSquadId: "home", awaySquadId: "away" });
    expect(decideRsvp(full, players(10), "in", BEFORE, opts))
      .toEqual({ allowed: true, rsvp: "waitlist" });
  });

  it("retains the existing capacity waitlist for a typed off-app opponent", () => {
    const full = match({ maxPlayers: 10, opponentName: "Northside FC" });
    expect(decideRsvp(full, players(10), "in", BEFORE, opts))
      .toEqual({ allowed: true, rsvp: "waitlist" });
  });

  it("does not waitlist someone already counted in that full total", () => {
    const full = match({ maxPlayers: 10 });
    const result = decideRsvp(full, players(10), "conditional", BEFORE, {
      isExistingConfirmed: true,
    });
    expect(result).toEqual({ allowed: true, rsvp: "conditional" });
  });

  it("allows dropping out after kickoff, while the match is still running", () => {
    const result = decideRsvp(match(), players(10), "out", DURING, opts);
    expect(result).toEqual({ allowed: true, rsvp: "out" });
  });

  it("allows dropping out of a full match", () => {
    const full = match({ maxPlayers: 10 });
    const result = decideRsvp(full, players(10), "out", BEFORE, opts);
    expect(result).toEqual({ allowed: true, rsvp: "out" });
  });
});

describe("transition effects", () => {
  it("announces the lock exactly once", () => {
    expect(effectsOfTransition("filling", "locked")).toEqual([{ kind: "locked" }]);
    expect(effectsOfTransition("locked", "locked")).toEqual([]);
  });

  it("announces at_risk when a locked match loses someone", () => {
    expect(effectsOfTransition("locked", "at_risk")).toEqual([{ kind: "at_risk" }]);
  });

  it("emits nothing for the ordinary passage of time", () => {
    expect(effectsOfTransition("locked", "live")).toEqual([]);
    expect(effectsOfTransition("live", "completed")).toEqual([]);
  });

  it("converts conditional pledges only on the transition into locked", () => {
    expect(shouldConvertConditionals("filling", "locked")).toBe(true);
    expect(shouldConvertConditionals("at_risk", "locked")).toBe(true);
    expect(shouldConvertConditionals("locked", "locked")).toBe(false);
    expect(shouldConvertConditionals("locked", "at_risk")).toBe(false);
  });
});
