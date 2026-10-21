import { MAX_RATING, MIN_RATING, STARS_MAX, STARS_MIN } from "../types";

/**
 * **#328 — how one player's ratings for one match become one number.** Owner, Tue 2026-10-20.
 *
 * A day rating was the plain mean, so a single grudge moved it as far as the rater liked: three
 * raters giving 4.5, 4.5 and 1 star read 67 where the room said 90. The rule is now
 * **median-anchored**: every rating is clamped to within one star of the group's median, then the
 * clamped values are averaged. 4.5 / 4.5 / 1 reads 83; 4.5 / 1.5 / 1 (most of the room rating low)
 * reads 33; an honest consensus is unchanged, because nobody in it sits more than a star away.
 *
 * **Every average of one player's ratings for one match goes through `robustMatchMean`.** The plain
 * mean is the same function with no clamp, so "which rule" is the only thing a caller chooses and
 * there is no second piece of averaging code to drift. The overall-rating formula is untouched; it
 * receives this number as its match score.
 *
 * **Future reveals only.** A reveal records the rule it used in its lateness audit (`averaging`),
 * an immutable event. An audit without the field — every reveal before #328 — means the plain mean,
 * so a game already revealed keeps its numbers on every surface.
 */
export const DAY_RATING_AVERAGING = "median_clamp_1_star" as const;
/** What a reveal that recorded no rule used. */
export const LEGACY_DAY_RATING_AVERAGING = "mean" as const;
export type DayRatingAveraging = typeof DAY_RATING_AVERAGING | typeof LEGACY_DAY_RATING_AVERAGING;
export const DAY_RATING_AVERAGINGS = [LEGACY_DAY_RATING_AVERAGING, DAY_RATING_AVERAGING] as const;

/** One star in engine units: the 50–99 engine scale spans the 1–5 star scale, so 49 / 4 = 12.25. */
export const ENGINE_POINTS_PER_STAR = (MAX_RATING - MIN_RATING) / (STARS_MAX - STARS_MIN);

function median(sorted: readonly number[]): number {
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

/**
 * The mean of `values` after clamping each to `[median − capPerSide, median + capPerSide]`.
 * `capPerSide = Infinity` is the plain mean, summed in the given order.
 */
export function robustMatchMean(values: readonly number[], capPerSide: number): number {
  if (values.length === 0) throw new RangeError("robustMatchMean needs at least one value");
  if (!(capPerSide >= 0)) throw new RangeError("capPerSide must be zero or more");
  for (const value of values) if (!Number.isFinite(value)) throw new RangeError("rating values must be finite");
  const anchor = Number.isFinite(capPerSide) ? median([...values].sort((a, b) => a - b)) : 0;
  const low = anchor - capPerSide;
  const high = anchor + capPerSide;
  return values.reduce((sum, value) => sum + Math.min(high, Math.max(low, value)), 0) / values.length;
}

/** One player's match average under `averaging`, in the unit the values are in. */
export function matchRatingMean(
  values: readonly number[],
  averaging: DayRatingAveraging,
  unit: "engine" | "stars",
): number {
  if (averaging === LEGACY_DAY_RATING_AVERAGING) return robustMatchMean(values, Infinity);
  return robustMatchMean(values, unit === "engine" ? ENGINE_POINTS_PER_STAR : 1);
}

/** The rule a recorded reveal used; no record is a reveal from before #328. */
export function recordedAveraging(audit: { averaging?: DayRatingAveraging } | null | undefined): DayRatingAveraging {
  return audit?.averaging ?? LEGACY_DAY_RATING_AVERAGING;
}
