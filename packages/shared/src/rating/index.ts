import {
  MAX_RATING,
  MIN_RATERS_TO_APPLY,
  MIN_RATING,
  PROVISIONAL_MATCHES,
} from "../types";

export type RatingResult = {
  rating: number;
  delta: number;
  applied: boolean;
};

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function assertRating(value: number, label: string): void {
  if (!Number.isFinite(value) || value < MIN_RATING || value > MAX_RATING) {
    throw new RangeError(`${label} must be between ${MIN_RATING} and ${MAX_RATING}`);
  }
}

/** Maps the player-facing 1.0–5.0 stars to the engine's established 50–99 scale. */
export function ratingStarsToEngineScore(stars: number): number {
  if (!Number.isFinite(stars) || stars < 1 || stars > 5 || !Number.isInteger(stars * 10)) {
    throw new RangeError("stars must be between 1.0 and 5.0 in one-decimal increments");
  }

  return Math.round(MIN_RATING + ((stars - 1) / 4) * (MAX_RATING - MIN_RATING));
}

export function applyMatchRatings(
  currentRating: number,
  matchesPlayed: number,
  received: number[],
): RatingResult {
  assertRating(currentRating, "currentRating");

  if (!Number.isFinite(matchesPlayed) || matchesPlayed < 0) {
    throw new RangeError("matchesPlayed must be non-negative");
  }

  for (const rating of received) {
    assertRating(rating, "received rating");
  }

  if (received.length < MIN_RATERS_TO_APPLY) {
    return { rating: currentRating, delta: 0, applied: false };
  }

  const matchScore = received.reduce((sum, rating) => sum + rating, 0) / received.length;
  const isProvisional = matchesPlayed < PROVISIONAL_MATCHES;
  const kFactor = isProvisional ? 0.25 : 0.1;
  const deltaCap = isProvisional ? 6 : 3;
  const requestedDelta = clamp(kFactor * (matchScore - currentRating), -deltaCap, deltaCap);
  const rating = clamp(currentRating + requestedDelta, MIN_RATING, MAX_RATING);

  return {
    rating,
    delta: rating - currentRating,
    applied: true,
  };
}

export function displayRating(rating: number): number {
  return Math.round(rating);
}
