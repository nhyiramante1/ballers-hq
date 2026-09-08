import { describe, expect, it } from "vitest";

import {
  persistedRatingScore,
  ratingRevealDecision,
  scheduledRatingRevealAt,
} from "./service";

const NOW = new Date("2026-08-17T18:00:00.000Z");
const KICKOFF = new Date("2026-08-16T16:00:00.000Z");

describe("rating policy", () => {
  it("schedules reveal 24 hours after the match ends", () => {
    expect(scheduledRatingRevealAt(KICKOFF, 90)).toEqual(
      new Date(KICKOFF.getTime() + 90 * 60_000 + 24 * 60 * 60_000),
    );
  });

  it("converts stars to the integer persistence boundary", () => {
    expect(persistedRatingScore(4.25)).toBe(90);
  });

  it("does not reveal completed-match ratings before their deadline", () => {
    expect(ratingRevealDecision({
      status: "completed",
      ratingsRevealAt: new Date(NOW.getTime() + 1),
      ratingsRevealedAt: null,
      now: NOW,
    })).toBe("not_due");
  });
});
