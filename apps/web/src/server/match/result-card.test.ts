import { MIN_RATERS_TO_APPLY } from "@campus-ball/shared";
import { ratingStarsToEngineScore } from "@campus-ball/shared/rating";
import { describe, expect, it } from "vitest";

import {
  resultCardBlockedCandidateIds,
  resultCardHeadline,
  resultCardScore,
  withRating,
  resultCardDayRating,
  selectResultCardMvp,
  type ResultCardMvpCandidate,
} from "./result-card";

const candidate = (overrides: Partial<ResultCardMvpCandidate> = {}): ResultCardMvpCandidate => ({
  userId: "player-1",
  name: "Maya Brooks",
  score: 84,
  raterCount: MIN_RATERS_TO_APPLY,
  publiclyVisible: true,
  hasParticipantBlock: false,
  ...overrides,
});

describe("result-card MVP selection", () => {
  it("shows nobody before reveal or below the anonymity threshold", () => {
    expect(selectResultCardMvp(false, [candidate()])).toBeNull();
    expect(selectResultCardMvp(true, [candidate({ raterCount: MIN_RATERS_TO_APPLY - 1 })])).toBeNull();
  });

  it("excludes private profiles and blockers from the public card", () => {
    expect(selectResultCardMvp(true, [
      candidate({ score: 99, publiclyVisible: false }),
      candidate({ userId: "player-2", score: 98, hasParticipantBlock: true }),
      candidate({ userId: "player-3", name: "Riley Chen", score: 86 }),
    ])).toEqual({ name: "Riley Chen", score: 86, raterCount: MIN_RATERS_TO_APPLY, voted: false });
  });

  it("breaks score ties by rater count, then name, so the image is stable", () => {
    expect(selectResultCardMvp(true, [
      candidate({ userId: "b", name: "Zoe", score: 88, raterCount: 4 }),
      candidate({ userId: "c", name: "Ama", score: 88, raterCount: 4 }),
      candidate({ userId: "a", name: "Maya", score: 88, raterCount: 3 }),
    ])?.name).toBe("Ama");
  });
});

describe("result-card block privacy", () => {
  it("excludes a candidate when either side of a participant relationship blocked the other", () => {
    const blocked = resultCardBlockedCandidateIds(
      ["candidate-blocker", "candidate-blocked", "candidate-clear"],
      ["participant-1", "participant-2"],
      [
        { blockerId: "candidate-blocker", blockedUserId: "participant-1" },
        { blockerId: "participant-2", blockedUserId: "candidate-blocked" },
        { blockerId: "outsider", blockedUserId: "candidate-clear" },
      ],
    );

    expect(blocked).toEqual(new Set(["candidate-blocker", "candidate-blocked"]));
  });
});

describe("result-card headlines", () => {
  const facts = {
    matchId: "match-123",
    venueName: "Huizenga",
    homeName: "Riverside",
    awayName: "Eastside",
    result: { status: "final", outcome: "home_win", forfeitedSide: null, homeScore: 3, awayScore: 2 } as const,
    attendance: 18,
    mvp: { name: "Maya", score: 86, dayRating: 8.6, raterCount: 4, voted: false },
  };

  it("is deterministic for the same match", () => {
    expect(resultCardHeadline(facts)).toBe(resultCardHeadline(facts));
  });

  it("prefers the revealed MVP over turnout copy", () => {
    expect(resultCardHeadline(facts)).toBe("Maya steals the show with an 86.");
  });

  it("uses only true facts and has a no-score fallback", () => {
    const headline = resultCardHeadline({ ...facts, result: null, attendance: 8, mvp: null });
    expect(["Full time: Riverside v Eastside.", "Full time at Huizenga."]).toContain(headline);
    expect(headline).not.toContain("goal");
  });
});

describe("resultCardScore", () => {
  const base = {
    awaySquadId: "away",
    awaySquadAcceptedAt: new Date("2026-10-10T00:00:00Z"),
    cancelledAt: null,
    resultRevision: 1,
    resultDisputedAt: null,
    resultChallengeClosesAt: new Date("2026-10-15T23:21:23Z"),
    resultHomeScore: 5,
    resultAwayScore: 1,
  };
  const now = new Date("2026-10-13T20:40:00Z");

  it("shows a reported score inside its dispute window as pending (owner, 2026-10-13)", () => {
    expect(resultCardScore(base, now)).toEqual({ home: 5, away: 1, pending: true });
  });

  it("shows the same score as final once the window has closed", () => {
    expect(resultCardScore(base, new Date("2026-10-16T00:00:00Z"))).toEqual({ home: 5, away: 1, pending: false });
  });

  it("shows nothing for a disputed, unreported, walkover, cancelled or unaccepted match", () => {
    expect(resultCardScore({ ...base, resultDisputedAt: now }, now)).toBeNull();
    expect(resultCardScore({ ...base, resultRevision: 0 }, now)).toBeNull();
    expect(resultCardScore({ ...base, resultHomeScore: null, resultAwayScore: null }, now)).toBeNull();
    expect(resultCardScore({ ...base, cancelledAt: now }, now)).toBeNull();
    expect(resultCardScore({ ...base, awaySquadAcceptedAt: null }, now)).toBeNull();
  });
});

describe("withRating", () => {
  it("uses the article the number is spoken with", () => {
    expect(withRating(86)).toBe("an 86");
    expect(withRating(80)).toBe("an 80");
    expect(withRating(100)).toBe("a 100");
    expect(withRating(75)).toBe("a 75");
    expect(withRating(98)).toBe("a 98");
  });
});

describe("public day-rating scale", () => {
  it("uses the same individual star conversion and mean rounding as the app", () => {
    expect(resultCardDayRating(Array(3).fill(ratingStarsToEngineScore(4.9)))).toBe(9.8);
    expect(resultCardDayRating(Array(3).fill(ratingStarsToEngineScore(1)))).toBe(2);
    expect(resultCardDayRating(Array(3).fill(ratingStarsToEngineScore(5)))).toBe(10);
    expect(resultCardDayRating([1, 5, 5].map(ratingStarsToEngineScore))).toBe(7.4);
    expect(resultCardDayRating([99, 99])).toBeNull();
  });
});
