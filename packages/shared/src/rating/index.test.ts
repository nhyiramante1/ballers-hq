import { describe, expect, it } from "vitest";

import { MAX_RATING, START_RATING } from "../types.js";
import {
  canRate,
  computePlayerRating,
  displayRating,
  engineScoreToRatingStars,
  receivedRatingResult,
  ratingMatchWeight,
  ratingStarsToEngineScore,
  showAsRatingCandidateToViewer,
} from "./index.js";

describe("canRate", () => {
  const rater = { userId: "rater", checkedInAt: new Date(), attendance: "unknown" as const, squadId: "home" };
  const ratee = { userId: "ratee", checkedInAt: new Date(), attendance: "unknown" as const, squadId: "home" };
  const match = { windowOpen: true, blocked: false };

  it("admits an active non-playing member but not an explicitly inactive attendee", () => {
    const spectator = { ...rater, checkedInAt: null, activeSquadMember: true };
    expect(canRate(spectator, ratee, match)).toBe(true);
    expect(showAsRatingCandidateToViewer(spectator, ratee, match)).toBe(true);
    expect(canRate({ ...rater, activeSquadMember: false }, ratee, match)).toBe(false);
    expect(canRate(spectator, { ...ratee, checkedInAt: null }, match)).toBe(false);
    expect(canRate(spectator, { ...ratee, userId: spectator.userId }, match)).toBe(false);
  });

  it.each([
    ["the window is closed", rater, ratee, { ...match, windowOpen: false }],
    ["the rater is missing", null, ratee, match],
    ["the rater did not check in", { ...rater, checkedInAt: null }, ratee, match],
    ["the ratee has no account", rater, { ...ratee, userId: null }, match],
    ["the ratee did not check in", rater, { ...ratee, checkedInAt: null }, match],
    ["the rating is for oneself", rater, rater, match],
    ["either participant blocked the other", rater, ratee, { ...match, blocked: true }],
  ] as const)("refuses when %s", (_label, candidateRater, candidateRatee, candidateMatch) => {
    expect(canRate(candidateRater, candidateRatee, candidateMatch)).toBe(false);
  });

  it("allows two distinct checked-in account players in an open unblocked match", () => {
    expect(canRate(rater, ratee, match)).toBe(true);
  });

  it("lets a vouched-present player rate and be rated without a check-in timestamp", () => {
    const vouchedRater = { ...rater, checkedInAt: null, attendance: "present" as const };
    const vouchedRatee = { ...ratee, checkedInAt: null, attendance: "present" as const };
    expect(canRate(vouchedRater, ratee, match)).toBe(true);
    expect(canRate(rater, vouchedRatee, match)).toBe(true);
  });

  it("defaults cross-squad rating to refusal and consults only the ratee opt-in", () => {
    const opponent = { ...ratee, squadId: "away" };
    const squadMatch = { ...match, homeSquadId: "home", awaySquadId: "away" };

    expect(canRate(rater, opponent, squadMatch)).toBe(false);
    expect(canRate(rater, opponent, { ...squadMatch, rateeAllowsCrossSquadRatings: false }))
      .toBe(false);
    expect(canRate(rater, opponent, { ...squadMatch, rateeAllowsCrossSquadRatings: true }))
      .toBe(true);
  });

  it("keeps same-side rating independent of opt-in and refuses invalid persisted sides", () => {
    const squadMatch = {
      ...match,
      homeSquadId: "home",
      awaySquadId: "away",
      rateeAllowsCrossSquadRatings: false,
    };
    expect(canRate(rater, ratee, squadMatch)).toBe(true);
    expect(canRate(rater, { ...ratee, squadId: null }, squadMatch)).toBe(false);
    expect(canRate(rater, { ...ratee, squadId: "third" }, squadMatch)).toBe(false);
  });
});

describe("showAsRatingCandidateToViewer", () => {
  const viewer = { userId: "viewer", checkedInAt: new Date(), attendance: "unknown" as const, squadId: "home" };
  const teammate = { userId: "teammate", checkedInAt: new Date(), attendance: "unknown" as const, squadId: "home" };
  const opponent = { userId: "opponent", checkedInAt: new Date(), attendance: "unknown" as const, squadId: "away" };
  const match = { windowOpen: true, blocked: false, homeSquadId: "home", awaySquadId: "away" };

  it("keeps same-side candidates block-neutral but hides unavailable opponents", () => {
    expect(showAsRatingCandidateToViewer(viewer, teammate, { ...match, blocked: true })).toBe(true);
    expect(showAsRatingCandidateToViewer(viewer, opponent, match)).toBe(false);
    expect(showAsRatingCandidateToViewer(viewer, opponent, {
      ...match,
      rateeAllowsCrossSquadRatings: true,
    })).toBe(true);
    expect(showAsRatingCandidateToViewer(viewer, opponent, {
      ...match,
      blocked: true,
      rateeAllowsCrossSquadRatings: true,
    })).toBe(false);
  });
});

describe("receivedRatingResult", () => {
  const ratings = [
    { raterName: "Zara", stars: 5 },
    { raterName: "Amir", stars: 4.3 },
    { raterName: "Bo", stars: 4 },
  ];

  it("returns no result for a viewer who was not eligible to be rated", () => {
    expect(receivedRatingResult({ eligible: false, revealed: true, ratings })).toBeNull();
  });

  it("reveals no identity or aggregate while the window is open", () => {
    expect(receivedRatingResult({ eligible: true, revealed: false, ratings }))
      .toEqual({ status: "pending" });
  });

  it.each([0, 1, 2])("reveals nothing from %s received ratings", (count) => {
    expect(receivedRatingResult({ eligible: true, revealed: true, ratings: ratings.slice(0, count) }))
      .toEqual({ status: "not_enough" });
  });

  it("reveals only a rounded aggregate and alphabetized rater names at the privacy threshold", () => {
    expect(receivedRatingResult({ eligible: true, revealed: true, ratings })).toEqual({
      status: "revealed",
      averageStars: 4.4,
      raterNames: ["Amir", "Bo", "Zara"],
    });
  });
});

describe("ratingStarsToEngineScore", () => {
  it.each([
    [1, 50],
    [3, 74.5],
    [4.3, 90.425],
    [5, 99],
  ])("maps %s stars to engine score %s", (stars, expected) => {
    expect(ratingStarsToEngineScore(stars)).toBeCloseTo(expected);
  });

  /**
   * `4.35` moved from this list to the one below on 2026-08-25: it is `8.7` on the ten-point
   * scale the owner wanted typeable, and 0.05 increments now admit it. `4.33` does not divide
   * into 0.05 and is still refused, so the guard has been widened rather than removed.
   */
  it.each([0.9, 5.1, 4.33, 4.375, Number.NaN])("refuses invalid star input %s", (stars) => {
    expect(() => ratingStarsToEngineScore(stars)).toThrow(RangeError);
  });
});

describe("computePlayerRating", () => {
  const match = (score: number, raterCount = 3) => ({ score, raterCount });

  it("keeps a one- or two-rater match dormant until its third rating arrives", () => {
    expect(computePlayerRating([match(99, 1)])).toBe(START_RATING);
    expect(computePlayerRating([match(99, 2)])).toBe(START_RATING);
    expect(computePlayerRating([match(99, 3)])).toBeGreaterThan(START_RATING);
  });

  it("weights five raters more than three, but with diminishing returns", () => {
    const threeRaterMove = computePlayerRating([match(99, 3)]) - START_RATING;
    const fiveRaterMove = computePlayerRating([match(99, 5)]) - START_RATING;
    expect(fiveRaterMove).toBeGreaterThan(threeRaterMove);
    expect(fiveRaterMove).toBeLessThan(2 * threeRaterMove);
    expect(ratingMatchWeight(3)).toBe(0.6);
    expect(ratingMatchWeight(5)).toBeCloseTo(5 / 7);
  });

  it("pushes the first match entirely out when the eleventh qualifies", () => {
    const firstTen = [match(50), ...Array.from({ length: 9 }, () => match(80))];
    const withEleventh = [...firstTen, match(99)];
    expect(computePlayerRating(withEleventh)).toBe(
      computePlayerRating([...Array.from({ length: 9 }, () => match(80)), match(99)]),
    );
    expect(computePlayerRating(withEleventh)).toBeGreaterThan(computePlayerRating(firstTen));
  });

  it("lets ten strong performances fully replace ten weak ones", () => {
    const weak = Array.from({ length: 10 }, () => match(50));
    const strong = match(ratingStarsToEngineScore(4.5));
    const sequence = Array.from({ length: 10 }, (_, index) =>
      computePlayerRating([...weak, ...Array.from({ length: index + 1 }, () => strong)]),
    );
    // `displayRating` is used here only to render the engine value legibly; the assertions are
    // about the progression, not the display. It floors as of 2026-08-25, so the middle figure
    // reads 57 rather than 58 — the computed score is unchanged.
    expect(displayRating(computePlayerRating(weak))).toBe(54);
    expect(displayRating(sequence[0]!)).toBe(57);
    expect(displayRating(sequence[4]!)).toBeGreaterThanOrEqual(72);
    expect(sequence[9]).toBe(computePlayerRating(Array.from({ length: 10 }, () => strong)));
  });

  it("keeps the starting prior load-bearing on a first-ever match", () => {
    const score = 50;
    const rating = computePlayerRating([match(score)]);
    expect(rating).toBeGreaterThan(score);
    expect(rating).toBeLessThan(START_RATING);
  });

  it("derives the top of the star mapping from the engine maximum", () => {
    expect(ratingStarsToEngineScore(5)).toBe(MAX_RATING);
  });

  it("ignores dormant matches without consuming a window position", () => {
    const qualifying = Array.from({ length: 10 }, () => match(90));
    expect(computePlayerRating([...qualifying, match(50, 1)]))
      .toBe(computePlayerRating(qualifying));
  });

  it.each([
    [{ score: 49, raterCount: 3 }],
    [{ score: 100, raterCount: 3 }],
    [{ score: 80, raterCount: -1 }],
  ])("rejects an invalid aggregate %o", (aggregate) => {
    expect(() => computePlayerRating([aggregate])).toThrow(RangeError);
  });
});

describe("displayRating", () => {
  /**
   * Owner 2026-08-25: *"if your rating is 80.5 it remains 80 until it crosses 81."* The stored
   * score keeps its precision; the shown number is the threshold actually passed. This used to
   * assert that `80.5` displayed as `81`.
   */
  it("floors to the threshold the player has actually crossed", () => {
    expect(displayRating(80.0)).toBe(80);
    expect(displayRating(80.5)).toBe(80);
    expect(displayRating(80.9)).toBe(80);
    expect(displayRating(81.0)).toBe(81);
    expect(displayRating(81.9)).toBe(81);
  });

  /** Rounding could show 100, which `MAX_RATING` says cannot exist. Flooring cannot. */
  it("never shows a number outside the scale", () => {
    expect(displayRating(99.6)).toBe(99);
    expect(displayRating(50.4)).toBe(50);
  });
});

describe('the typed ten-point scale', () => {
  /**
   * The owner's rule: *"the same looking rating on both surfaces must be applied the same in the
   * backend"* — 5★ is 10.0 and 2★ is 4.0, so ten-scale simply halves to stars.
   */
  it('accepts every tenth of the ten-point scale, including the odd ones', () => {
    for (let ten = 2.0; ten <= 10.0 + 1e-9; ten = Math.round((ten + 0.1) * 10) / 10) {
      const stars = ten / 2;
      expect(() => ratingStarsToEngineScore(stars), `${ten}/10`).not.toThrow();
    }
  });

  /** The reason `ratings.overall` was widened: 81 values could not survive 50 integer slots. */
  it('round-trips every one of them through the engine score', () => {
    for (let ten = 2.0; ten <= 10.0 + 1e-9; ten = Math.round((ten + 0.1) * 10) / 10) {
      const stars = Math.round((ten / 2) * 100) / 100;
      const recovered = engineScoreToRatingStars(ratingStarsToEngineScore(stars));
      expect(Math.round(recovered * 2 * 10) / 10, `${ten}/10`).toBe(ten);
    }
  });
});
