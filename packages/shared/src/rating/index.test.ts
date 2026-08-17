import { describe, expect, it } from "vitest";

import { applyMatchRatings, displayRating, ratingStarsToEngineScore } from "./index.js";

describe("ratingStarsToEngineScore", () => {
  it.each([
    [1, 50],
    [3, 75],
    [4.3, 90],
    [5, 99],
  ])("maps %s stars to engine score %s", (stars, expected) => {
    expect(ratingStarsToEngineScore(stars)).toBe(expected);
  });

  it.each([0.9, 5.1, 4.35, Number.NaN])("refuses invalid star input %s", (stars) => {
    expect(() => ratingStarsToEngineScore(stars)).toThrow(RangeError);
  });
});

describe("applyMatchRatings", () => {
  it("leaves an unrated player unchanged in a sparse, asymmetric round", () => {
    const receivedByPlayer = [[90, 88, 92], [75, 80], []] as const;
    const results = receivedByPlayer.map((received) =>
      applyMatchRatings(80, 3, [...received]),
    );

    expect(results).toEqual([
      { rating: 82.5, delta: 2.5, applied: true },
      { rating: 80, delta: 0, applied: false },
      { rating: 80, delta: 0, applied: false },
    ]);
  });

  it("does not apply a change with fewer than three raters", () => {
    expect(applyMatchRatings(80, 0, [99, 99])).toEqual({
      rating: 80,
      delta: 0,
      applied: false,
    });
  });

  it("applies the arithmetic mean with exactly three raters", () => {
    expect(applyMatchRatings(80, 0, [84, 90, 96])).toEqual({
      rating: 82.5,
      delta: 2.5,
      applied: true,
    });
  });

  it("switches from the provisional factor to the settled factor at match five", () => {
    expect(applyMatchRatings(80, 4, [90, 90, 90]).delta).toBe(2.5);
    expect(applyMatchRatings(80, 5, [90, 90, 90]).delta).toBe(1);
  });

  it("clamps a provisional increase to six points", () => {
    expect(applyMatchRatings(50, 0, [99, 99, 99])).toEqual({
      rating: 56,
      delta: 6,
      applied: true,
    });
  });

  it("clamps a provisional decrease to six points", () => {
    expect(applyMatchRatings(99, 0, [50, 50, 50])).toEqual({
      rating: 93,
      delta: -6,
      applied: true,
    });
  });

  it("clamps settled changes in both directions to three points", () => {
    expect(applyMatchRatings(50, 5, [99, 99, 99]).delta).toBe(3);
    expect(applyMatchRatings(99, 5, [50, 50, 50]).delta).toBe(-3);
  });

  it("keeps the result within the lower rating boundary", () => {
    expect(applyMatchRatings(50, 0, [50, 50, 50]).rating).toBe(50);
  });

  it("keeps the result within the upper rating boundary", () => {
    expect(applyMatchRatings(99, 0, [99, 99, 99]).rating).toBe(99);
  });

  it("preserves a sub-half-point movement in the stored rating", () => {
    const result = applyMatchRatings(80, 5, [83, 83, 83]);

    expect(result.rating).toBeCloseTo(80.3);
    expect(result.delta).toBeCloseTo(0.3);
    expect(result.applied).toBe(true);
  });

  it.each([49, 100, Number.NaN])("throws for invalid current rating %s", (rating) => {
    expect(() => applyMatchRatings(rating, 0, [])).toThrow(RangeError);
  });

  it.each([-1, Number.NaN])("throws for invalid matches played %s", (matchesPlayed) => {
    expect(() => applyMatchRatings(80, matchesPlayed, [])).toThrow(RangeError);
  });

  it.each([49, 100, Number.NaN])("throws for invalid received rating %s", (rating) => {
    expect(() => applyMatchRatings(80, 0, [80, 80, rating])).toThrow(RangeError);
  });

  it("approaches a consistent score over ten matches without overshooting it", () => {
    let rating = 80;
    const sequence: number[] = [];

    for (let matchesPlayed = 0; matchesPlayed < 10; matchesPlayed += 1) {
      rating = applyMatchRatings(rating, matchesPlayed, [90, 90, 90]).rating;
      sequence.push(rating);
    }

    expect(sequence.every((value) => value < 90)).toBe(true);
    expect(
      sequence.every(
        (value, index) => index === 0 || value > Math.max(...sequence.slice(0, index)),
      ),
    ).toBe(true);
    expect(rating).toBeGreaterThan(86);
  });
});

describe("displayRating", () => {
  it("rounds only for display", () => {
    expect(displayRating(80.49)).toBe(80);
    expect(displayRating(80.5)).toBe(81);
  });
});
