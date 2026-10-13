import { MIN_RATERS_TO_APPLY } from "@campus-ball/shared";
import { describe, expect, it } from "vitest";

import {
  resultCardBlockedCandidateIds,
  resultCardHeadline,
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
    ])).toEqual({ name: "Riley Chen", score: 86, raterCount: MIN_RATERS_TO_APPLY });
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
    mvp: { name: "Maya", score: 86, raterCount: 4 },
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
