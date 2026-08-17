import {
  MAX_RATING,
  MIN_RATERS_TO_APPLY,
  MIN_RATING,
  PRIOR_WEIGHT,
  RATER_SHRINK,
  RATING_WINDOW_MATCHES,
  START_RATING,
  STARS_MAX,
  STARS_MIN,
} from "../types";

export type MatchRatingAggregate = {
  /** Arithmetic mean of the engine-scale ratings received in one match. */
  score: number;
  raterCount: number;
};

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function assertRating(value: number, label: string): void {
  if (!Number.isFinite(value) || value < MIN_RATING || value > MAX_RATING) {
    throw new RangeError(`${label} must be between ${MIN_RATING} and ${MAX_RATING}`);
  }
}

/** Maps the player-facing star scale to the engine scale without rounding the maths. */
export function ratingStarsToEngineScore(stars: number): number {
  if (
    !Number.isFinite(stars) ||
    stars < STARS_MIN ||
    stars > STARS_MAX ||
    !Number.isInteger(stars * 10)
  ) {
    throw new RangeError(
      `stars must be between ${STARS_MIN.toFixed(1)} and ${STARS_MAX.toFixed(1)} in one-decimal increments`,
    );
  }

  return MIN_RATING + (
    (stars - STARS_MIN) * (MAX_RATING - MIN_RATING)
    / (STARS_MAX - STARS_MIN)
  );
}

/** Weight one match by its rater count, with diminishing returns for large turnouts. */
export function ratingMatchWeight(raterCount: number): number {
  if (!Number.isInteger(raterCount) || raterCount < MIN_RATERS_TO_APPLY) {
    throw new RangeError(`raterCount must be an integer of at least ${MIN_RATERS_TO_APPLY}`);
  }
  return raterCount / (raterCount + RATER_SHRINK);
}

/**
 * Recomputes a player's rating from stored match aggregates rather than incrementally.
 *
 * Input is chronological. Sub-threshold matches remain stored but dormant, and do not
 * consume one of the window positions. Recomputing means a lone rating becomes active
 * naturally when a second arrives and an eleventh match removes the first entirely.
 */
export function computePlayerRating(matches: readonly MatchRatingAggregate[]): number {
  for (const match of matches) {
    assertRating(match.score, "match score");
    if (!Number.isInteger(match.raterCount) || match.raterCount < 0) {
      throw new RangeError("raterCount must be a non-negative integer");
    }
  }

  const window = matches
    .filter((match) => match.raterCount >= MIN_RATERS_TO_APPLY)
    .slice(-RATING_WINDOW_MATCHES);
  let weightedScores = PRIOR_WEIGHT * START_RATING;
  let totalWeight = PRIOR_WEIGHT;
  for (const match of window) {
    const weight = ratingMatchWeight(match.raterCount);
    weightedScores += weight * match.score;
    totalWeight += weight;
  }
  return clamp(weightedScores / totalWeight, MIN_RATING, MAX_RATING);
}

export function displayRating(rating: number): number {
  return Math.round(rating);
}
