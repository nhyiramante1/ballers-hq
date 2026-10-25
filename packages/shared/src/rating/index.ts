import {
  MAX_RATING,
  MIN_RATERS_TO_APPLY,
  MIN_RATING,
  PRIOR_WEIGHT,
  RATER_SHRINK,
  RATING_WINDOW_MATCHES,
  STARS_MAX,
  STARS_MIN,
  STARS_STEP,
  START_RATING,
} from "../types";
import type { ReceivedRatingResult } from "../contract";
import type { Attendance } from "../types";
export { lateCandidatesHaveBeenSeen } from './early-reveal';

export { applyLatenessPenalty, latenessSteps, LATENESS_RULES_VERSION, LEGACY_LATENESS_RULES_VERSION, TEN_MINUTE_LATENESS_RULES_VERSION, type LatenessRulesVersion } from "./lateness";
export { settledArrivalRating, ratingAdjustment, ratingAdjustmentSchema, latenessAuditSchema, latenessEnvelopeSchema, latenessSummary, latenessDetails } from "./lateness-audit";
export type { LatenessRatingAudit, RatingAdjustment } from "./lateness-audit";
export { recapRatingsForMatch, settledRecapDayScores } from "./recap";
export { DAY_RATING_AVERAGING, LEGACY_DAY_RATING_AVERAGING, ENGINE_POINTS_PER_STAR, matchRatingMean, recordedAveraging, robustMatchMean } from "./match-mean";
export type { DayRatingAveraging } from "./match-mean";
import { LEGACY_DAY_RATING_AVERAGING, matchRatingMean, type DayRatingAveraging } from "./match-mean";
export type { LatenessRatingInput, LatenessRatingResult } from "./lateness";

export function formatRating100(value: number | null | undefined, source: 'overall' | 'stars' | 'ten' = 'overall'): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const points = value * (source === 'stars' ? 20 : source === 'ten' ? 10 : 1);
  const bounded = Math.min(100, Math.max(0, points));
  return String(source === 'overall' ? displayRating(bounded) : Math.round(bounded));
}

export type MatchRatingAggregate = {
  /** The engine-scale ratings received in one match, averaged by `matchRatingMean` (#328). */
  score: number;
  raterCount: number;
};

export type RatingParticipant = {
  userId: string | null;
  activeSquadMember?: boolean;
  checkedInAt: Date | string | null;
  attendance: Attendance;
  /** Persisted side on this match, not current squad membership. */
  squadId?: string | null;
};

/** A check-in or an accepted attendance vouch means the player took part. */
export function attended(player: Pick<RatingParticipant, "checkedInAt" | "attendance">): boolean {
  return player.checkedInAt !== null || player.attendance === "present";
}

export type RatingMatchContext = {
  windowOpen: boolean;
  blocked: boolean;
  /** Absent/null away means an ordinary match, where persisted sides do not gate rating. */
  homeSquadId?: string | null;
  awaySquadId?: string | null;
  /** The receiving player's private preference; absence is the safe opted-out default. */
  rateeAllowsCrossSquadRatings?: boolean;
};

type RatingSideRelationship = "ordinary" | "same" | "cross" | "invalid";

function ratingSideRelationship(
  rater: RatingParticipant,
  ratee: RatingParticipant,
  match: RatingMatchContext,
): RatingSideRelationship {
  const awaySquadId = match.awaySquadId ?? null;
  if (awaySquadId === null) return "ordinary";
  const homeSquadId = match.homeSquadId ?? null;
  const raterSquadId = rater.squadId ?? null;
  const rateeSquadId = ratee.squadId ?? null;
  if (
    homeSquadId === null ||
    raterSquadId === null ||
    rateeSquadId === null ||
    ![homeSquadId, awaySquadId].includes(raterSquadId) ||
    ![homeSquadId, awaySquadId].includes(rateeSquadId)
  ) return "invalid";
  return raterSquadId === rateeSquadId ? "same" : "cross";
}

function participantsMayRate(
  rater: RatingParticipant | null | undefined,
  ratee: RatingParticipant | null | undefined,
  windowOpen: boolean,
): rater is RatingParticipant {
  return Boolean(
    rater?.userId &&
    ratee?.userId &&
    windowOpen &&
    (rater.activeSquadMember ?? attended(rater)) &&
    attended(ratee) &&
    rater.userId !== ratee.userId,
  );
}

/**
 * One rating eligibility boundary shared by the HTTP service and the in-memory review API.
 * `windowOpen` deliberately carries each runtime's authoritative match-clock decision; the
 * participant, self-rating, and symmetric block rules must not be reimplemented on either side.
 * CV-190 extends this same match argument with cross-squad permission rather than adding a second
 * eligibility function beside it.
 */
export function canRate(
  rater: RatingParticipant | null | undefined,
  ratee: RatingParticipant | null | undefined,
  match: RatingMatchContext,
): boolean {
  if (!participantsMayRate(rater, ratee, match.windowOpen) || !ratee || match.blocked) return false;
  const relationship = ratingSideRelationship(rater, ratee, match);
  return relationship === "ordinary" ||
    relationship === "same" ||
    (relationship === "cross" && match.rateeAllowsCrossSquadRatings === true);
}

/**
 * Viewer-safe candidate projection. Same-side rows remain visible despite a block so an incoming
 * block cannot be inferred; opponents require both opt-in and no block before they are offered.
 */
export function showAsRatingCandidateToViewer(
  viewer: RatingParticipant | null | undefined,
  candidate: RatingParticipant | null | undefined,
  match: RatingMatchContext,
): boolean {
  if (!participantsMayRate(viewer, candidate, match.windowOpen) || !candidate) return false;
  const relationship = ratingSideRelationship(viewer, candidate, match);
  if (relationship === "ordinary" || relationship === "same") return true;
  return relationship === "cross" &&
    !match.blocked &&
    match.rateeAllowsCrossSquadRatings === true;
}

/** 20. The integer number of legal steps in one star, so rounding never multiplies 0.05 back. */
const STEPS_PER_STAR = Math.round(1 / STARS_STEP);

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
    !Number.isInteger(Math.round(stars * 1000) / 50)
  ) {
    throw new RangeError(
      `stars must be between ${STARS_MIN.toFixed(1)} and ${STARS_MAX.toFixed(1)} in increments of ${STARS_STEP}`,
    );
  }

  return MIN_RATING + (
    (stars - STARS_MIN) * (MAX_RATING - MIN_RATING)
    / (STARS_MAX - STARS_MIN)
  );
}

/**
 * The inverse — CV-85, and it works because of a property CV-37's review measured.
 *
 * **The stored column is an integer and the mapping is fractional**, so recovering a star value
 * is only honest if the rounding never collapsed two of them together. It does not: the step is
 * `49/40 = 1.225`, which exceeds 1, so all 41 allowed star values round to 41 distinct integers.
 * That was verified by mapping every one of them during CV-37's sign-off, and noted then as
 * incidental with no caller. **This is the caller.**
 *
 * **What it is for**: the rating screen could not show what had already been given, because
 * nothing could turn a stored score back into the number that was tapped. Rounded to one
 * decimal because that is the increment the scale admits; a raw division would hand back
 * `3.9999999999` for a value somebody chose as `4`.
 */
export function engineScoreToRatingStars(score: number): number {
  assertRating(score, "engine score");
  const stars = STARS_MIN + (
    (score - MIN_RATING) * (STARS_MAX - STARS_MIN)
    / (MAX_RATING - MIN_RATING)
  );
  // Divide, never multiply back: `Math.round(1.2 / 0.05) * 0.05` is `1.2000000000000002`, because
  // 0.05 has no exact binary form. Scaling by the integer number of steps and dividing keeps every
  // legal star value exactly representable, which the round-trip test asserts value by value.
  return Math.round(stars * STEPS_PER_STAR) / STEPS_PER_STAR;
}

/**
 * Builds the viewer-safe result of ratings received for one match.
 *
 * Keeping the gate here means the database service and the mock cannot disagree about the
 * privacy promise. In particular, the sub-threshold shapes contain neither the names nor an
 * average that could identify one person's score by arithmetic.
 */
export function receivedRatingResult(args: {
  eligible: boolean;
  revealed: boolean;
  ratings: readonly { raterName: string; stars: number }[];
  adjustment?: import("./lateness-audit").RatingAdjustment;
  /** The rule the reveal recorded (`recordedAveraging`); a legacy reveal keeps the plain mean. */
  averaging?: DayRatingAveraging;
}): ReceivedRatingResult | null {
  if (!args.eligible) return null;
  if (!args.revealed) return { status: "pending" };
  if (args.ratings.length < MIN_RATERS_TO_APPLY) return { status: "not_enough" };

  return {
    status: "revealed",
    averageStars: receivedAverageStars(args.ratings.map((rating) => rating.stars),
      args.averaging ?? LEGACY_DAY_RATING_AVERAGING),
    ...(args.adjustment ? { adjustment: args.adjustment } : {}),
    raterNames: args.ratings.map((rating) => rating.raterName)
      .sort((left, right) => left.localeCompare(right)),
  };
}

/** The stars a player is shown for one match, to the tenth, under the rule its reveal recorded. */
export function receivedAverageStars(stars: readonly number[], averaging: DayRatingAveraging): number {
  return Math.round(matchRatingMean(stars, averaging, "stars") * 10) / 10;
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
 * consume one of the window positions. Recomputing means sub-threshold ratings become active
 * naturally when the minimum arrives and an eleventh qualifying match removes the first.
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

/**
 * **Floors, and does not round — owner 2026-08-25.** *"if your rating is 80.5 it remains 80 until
 * it crosses 81."* So the stored score keeps its full precision and the shown number is the
 * threshold you have actually passed: `80.5` and `80.9` both read `80`, `81.9` reads `81`.
 *
 * **Rounding also let the shown number leave the scale.** `MAX_RATING` is 99, so a stored `99.6`
 * rounded to `100` — a value the rating system says cannot exist — on the one surface a player
 * reads about themselves. Flooring cannot produce it.
 *
 * **A displayed number that only ever goes up when a threshold is truly crossed is the honest
 * one.** Rounding made half a point of progress look like a whole one, and then made the next
 * half-point look like none at all.
 */
export function displayRating(rating: number): number {
  return Math.floor(rating);
}

/** One revealed day score for personal/Home/history presentations, including legacy reveals. */
export function revealedDayScore(result: ReceivedRatingResult | null | undefined): number | null {
  if (result?.status !== 'revealed' || result.raterNames.length < MIN_RATERS_TO_APPLY) return null;
  return result.adjustment ? Math.min(result.adjustment.rawDayScore,
    result.adjustment.adjustedDayScore + (result.adjustment.latenessRestored ?? 0)) : result.averageStars * 20;
}

export { newPlayersToRate } from './new-players';
