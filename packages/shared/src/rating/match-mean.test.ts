import { describe, expect, it } from "vitest";
import {
  DAY_RATING_AVERAGING,
  ENGINE_POINTS_PER_STAR,
  LEGACY_DAY_RATING_AVERAGING,
  matchRatingMean,
  recordedAveraging,
  robustMatchMean,
} from "./match-mean";
import { ratingStarsToEngineScore, receivedRatingResult } from "./index";

const day = (stars: readonly number[]) => Math.round(matchRatingMean(stars, DAY_RATING_AVERAGING, "stars") * 20);
const plainDay = (stars: readonly number[]) => Math.round(matchRatingMean(stars, LEGACY_DAY_RATING_AVERAGING, "stars") * 20);

describe("#328 robustMatchMean — median-anchored, one star either side", () => {
  it("reproduces the owner's two examples", () => {
    expect(plainDay([4.5, 4.5, 1])).toBe(67);
    expect(day([4.5, 4.5, 1])).toBe(83);
    expect(day([4.5, 1.5, 1])).toBe(33);
  });

  it("leaves an honest consensus untouched (nobody more than a star from the median)", () => {
    for (const stars of [[4, 4, 4], [3.5, 4, 4.5], [3, 4, 4, 5], [2, 2.5, 3, 2, 2.5]]) {
      expect(matchRatingMean(stars, DAY_RATING_AVERAGING, "stars"))
        .toBeCloseTo(matchRatingMean(stars, LEGACY_DAY_RATING_AVERAGING, "stars"), 12);
    }
  });

  it("keeps an honest low rating low: a room that agrees on 1.5 reads 1.5", () => {
    expect(matchRatingMean([1.5, 1.5, 1, 2, 1.5], DAY_RATING_AVERAGING, "stars")).toBeCloseTo(1.5, 12);
  });

  it("caps one grudge at any turnout: 3, 5 and 15 raters", () => {
    expect(matchRatingMean([4.5, 4.5, 1], DAY_RATING_AVERAGING, "stars")).toBeCloseTo((4.5 + 4.5 + 3.5) / 3, 12);
    expect(matchRatingMean([4, 4, 4, 4, 1], DAY_RATING_AVERAGING, "stars")).toBeCloseTo((4 * 4 + 3) / 5, 12);
    const fifteen = [...Array(14).fill(4), 1];
    expect(matchRatingMean(fifteen, DAY_RATING_AVERAGING, "stars")).toBeCloseTo((14 * 4 + 3) / 15, 12);
  });

  it("caps several grudges too, each to a star below the median", () => {
    expect(matchRatingMean([4, 4, 4, 1, 1], DAY_RATING_AVERAGING, "stars")).toBeCloseTo((3 * 4 + 2 * 3) / 5, 12);
  });

  it("caps a friend boost the same way from above", () => {
    expect(matchRatingMean([2, 2, 5], DAY_RATING_AVERAGING, "stars")).toBeCloseTo((2 + 2 + 3) / 3, 12);
  });

  it("anchors a split room on the middle of the two halves (even count)", () => {
    // Median of 1,1,5,5 is 3; both camps are clamped to within a star of it.
    expect(matchRatingMean([1, 1, 5, 5], DAY_RATING_AVERAGING, "stars")).toBeCloseTo(3, 12);
    // Even count, no outlier: median 3.75 and nobody further than a star, so unchanged.
    expect(matchRatingMean([3, 3.5, 4, 4.5], DAY_RATING_AVERAGING, "stars")).toBeCloseTo(3.75, 12);
  });

  it("treats ties at the median and exactly-one-star values as in range", () => {
    expect(matchRatingMean([3, 4, 4, 5], DAY_RATING_AVERAGING, "stars")).toBeCloseTo(4, 12);
    expect(matchRatingMean([4, 4, 3], DAY_RATING_AVERAGING, "stars")).toBeCloseTo(11 / 3, 12);
  });

  it("is order-independent", () => {
    expect(robustMatchMean([1, 4.5, 4.5], 1)).toBeCloseTo(robustMatchMean([4.5, 1, 4.5], 1), 12);
  });

  it("uses 12.25 engine points per star, so engine and star averages describe the same rule", () => {
    expect(ENGINE_POINTS_PER_STAR).toBe(12.25);
    const stars = [4.5, 4.5, 1];
    const engine = matchRatingMean(stars.map(ratingStarsToEngineScore), DAY_RATING_AVERAGING, "engine");
    // The mapping is affine (stars 1 -> 50, each star 12.25), so clamping and averaging commute with it.
    expect(engine).toBeCloseTo(50 + (matchRatingMean(stars, DAY_RATING_AVERAGING, "stars") - 1) * ENGINE_POINTS_PER_STAR, 9);
  });

  it("is the plain mean, summed in order, under the legacy rule", () => {
    const values = [87, 93, 50, 61.5];
    expect(matchRatingMean(values, LEGACY_DAY_RATING_AVERAGING, "engine"))
      .toBe(values.reduce((sum, value) => sum + value, 0) / values.length);
  });

  it("refuses an empty or non-finite input rather than inventing a score", () => {
    expect(() => robustMatchMean([], 1)).toThrow(RangeError);
    expect(() => robustMatchMean([Number.NaN, 4], 1)).toThrow(RangeError);
    expect(() => robustMatchMean([4], -1)).toThrow(RangeError);
  });

  it("reads a reveal with no recorded rule as the plain mean", () => {
    expect(recordedAveraging(undefined)).toBe(LEGACY_DAY_RATING_AVERAGING);
    expect(recordedAveraging({})).toBe(LEGACY_DAY_RATING_AVERAGING);
    expect(recordedAveraging({ averaging: DAY_RATING_AVERAGING })).toBe(DAY_RATING_AVERAGING);
  });
});

describe("#328 receivedRatingResult follows the rule the reveal recorded", () => {
  const ratings = [4.5, 4.5, 1].map((stars, index) => ({ raterName: `R${index}`, stars }));
  it("shows a new reveal's stars median-anchored", () => {
    expect(receivedRatingResult({ eligible: true, revealed: true, ratings, averaging: DAY_RATING_AVERAGING }))
      .toMatchObject({ status: "revealed", averageStars: 4.2 });
  });
  it("keeps a pre-#328 reveal's stars as they were", () => {
    expect(receivedRatingResult({ eligible: true, revealed: true, ratings })).toMatchObject({ averageStars: 3.3 });
  });
});
