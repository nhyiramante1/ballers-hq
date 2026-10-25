import { MAX_RATING, MIN_RATERS_TO_APPLY, MIN_RATING, RATER_SHRINK } from "../types";

export const LEGACY_LATENESS_RULES_VERSION = "2026-10-18-v1";
export const TEN_MINUTE_LATENESS_RULES_VERSION = "2026-10-24-v2";
/**
 * **Owner, Sun 2026-10-25: up to five minutes late costs nothing.** v2 charged one point from the
 * second minute, so a player two minutes late lost a point, which is harsh for a casual game.
 * v3: up to 5 min 0; over 5 up to 10 -1; over 10 up to 20 -2; over 20 up to 30 -3; one more per
 * further 10 minutes, under the same cap as before.
 */
export const LATENESS_RULES_VERSION = "2026-10-25-v3";
export type LatenessRulesVersion = typeof LEGACY_LATENESS_RULES_VERSION | typeof TEN_MINUTE_LATENESS_RULES_VERSION
  | typeof LATENESS_RULES_VERSION;
const SUPPORTED_RULES: readonly string[] = [LEGACY_LATENESS_RULES_VERSION, TEN_MINUTE_LATENESS_RULES_VERSION, LATENESS_RULES_VERSION];

const MINUTE = 60_000;
/** The step deduction before the cap, for a delay in milliseconds past the baseline. */
export function latenessSteps(rulesVersion: LatenessRulesVersion, delay: number): number {
  if (rulesVersion === LEGACY_LATENESS_RULES_VERSION) return Math.ceil(Math.max(0, delay - MINUTE) / (5 * MINUTE));
  if (rulesVersion === TEN_MINUTE_LATENESS_RULES_VERSION) return Math.ceil(Math.max(0, delay - MINUTE) / (10 * MINUTE));
  if (delay <= 5 * MINUTE) return 0;
  if (delay <= 10 * MINUTE) return 1;
  return 1 + Math.ceil((delay - 10 * MINUTE) / (10 * MINUTE));
}

export type LatenessRatingInput = {
  rulesVersion?: string;
  rawEngineScore: number;
  rawDayScore: number;
  raterCount: number;
  kickoffAt: Date;
  arrivalAt: Date | null;
  arrangedArrivalAt?: Date | null;
  commitment: "before_kickoff" | "walk_in" | "unknown";
  excused: boolean;
};

export type LatenessRatingResult = {
  rulesVersion: LatenessRulesVersion;
  rawEngineScore: number;
  rawDayScore: number;
  adjustedEngineScore: number;
  adjustedDayScore: number;
  penalty: number;
  cap: number | null;
  minutesLate: number | null;
  reason: "late" | "on_time" | "not_enough_raters" | "excused" | "walk_in" | "unknown";
};

function timestamp(date: Date): number {
  const value = date.getTime();
  if (!Number.isFinite(value)) throw new RangeError("Arrival and kickoff dates must be valid");
  return value;
}

export function applyLatenessPenalty(input: LatenessRatingInput): LatenessRatingResult {
  const rulesVersion = (input.rulesVersion ?? LATENESS_RULES_VERSION) as LatenessRulesVersion;
  if (!SUPPORTED_RULES.includes(rulesVersion)) {
    throw new RangeError(`Unsupported lateness rules version: ${rulesVersion}`);
  }
  const { rawEngineScore, rawDayScore, raterCount } = input;
  if (!Number.isFinite(rawEngineScore) || rawEngineScore < MIN_RATING || rawEngineScore > MAX_RATING) {
    throw new RangeError(`rawEngineScore must be between ${MIN_RATING} and ${MAX_RATING}`);
  }
  if (!Number.isFinite(rawDayScore) || rawDayScore < 20 || rawDayScore > 100) {
    throw new RangeError("rawDayScore must be between 20 and 100");
  }
  if (!Number.isInteger(raterCount) || raterCount < 0) {
    throw new RangeError("raterCount must be a non-negative integer");
  }
  const kickoff = timestamp(input.kickoffAt);
  const arrival = input.arrivalAt === null ? null : timestamp(input.arrivalAt);
  const baseline = input.arrangedArrivalAt == null
    ? kickoff
    : timestamp(input.arrangedArrivalAt) + 10 * 60_000;
  const delay = arrival === null ? null : Math.max(0, arrival - baseline);
  const result: LatenessRatingResult = {
    rulesVersion,
    rawEngineScore,
    rawDayScore,
    adjustedEngineScore: rawEngineScore,
    adjustedDayScore: rawDayScore,
    penalty: 0,
    cap: raterCount < MIN_RATERS_TO_APPLY ? null
      : 10 * MIN_RATERS_TO_APPLY / (MIN_RATERS_TO_APPLY + RATER_SHRINK)
        * (raterCount + RATER_SHRINK) / raterCount,
    minutesLate: delay === null ? null : Math.floor(delay / 60_000),
    reason: "on_time",
  };
  if (input.commitment === "walk_in") return { ...result, reason: "walk_in" };
  if (input.excused) return { ...result, reason: "excused" };
  if (input.commitment === "unknown" || delay === null) return { ...result, reason: "unknown" };
  if (raterCount < MIN_RATERS_TO_APPLY) return { ...result, reason: "not_enough_raters" };
  const basePenalty = latenessSteps(rulesVersion, delay);
  const enginePointsPerDayPoint = (MAX_RATING - MIN_RATING) / 80;
  const penalty = Math.min(basePenalty, result.cap!, rawDayScore - 20,
    (rawEngineScore - MIN_RATING) / enginePointsPerDayPoint);
  return {
    ...result,
    penalty,
    adjustedDayScore: rawDayScore - penalty,
    adjustedEngineScore: rawEngineScore - penalty * enginePointsPerDayPoint,
    reason: basePenalty > 0 ? "late" : "on_time",
  };
}
