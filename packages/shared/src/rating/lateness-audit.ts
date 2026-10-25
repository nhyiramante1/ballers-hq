import { z } from 'zod';
import { arrivalCommitment } from '../arrivals';
import { applyLatenessPenalty, LATENESS_RULES_VERSION } from './lateness';
import { DAY_RATING_AVERAGINGS, type DayRatingAveraging } from './match-mean';

export const ratingAdjustmentSchema = z.object({
  rulesVersion: z.string(),
  rawDayScore: z.number().min(20).max(100),
  adjustedDayScore: z.number().min(20).max(100),
  penalty: z.number().nonnegative(),
  /** Private own-score projection only; immutable public reveal audit is unchanged. */
  latenessRestored: z.number().nonnegative().optional(),
  minutesLate: z.number().nonnegative().nullable(),
  reason: z.enum(['late', 'on_time', 'not_enough_raters', 'excused', 'walk_in', 'unknown']),
});
export type RatingAdjustment = z.infer<typeof ratingAdjustmentSchema>;
export const latenessAuditSchema = ratingAdjustmentSchema.extend({
  rawEngineScore: z.number(), adjustedEngineScore: z.number(),
  /** #328: how `rawEngineScore` was averaged. Absent on every reveal before it — the plain mean. */
  averaging: z.enum(DAY_RATING_AVERAGINGS).optional(),
  raterCount: z.number().int().nonnegative(), cap: z.number().nullable(),
  evidence: z.object({
    kickoffAt: z.iso.datetime(), arrivalAt: z.iso.datetime().nullable(),
    firstCommittedAt: z.iso.datetime().nullable(), arrangedArrivalAt: z.iso.datetime().nullable(),
    addedAfterFullTimeAt: z.iso.datetime().nullable(),
    commitment: z.enum(['before_kickoff', 'walk_in', 'unknown']), excused: z.boolean(),
  }),
});
export type LatenessRatingAudit = z.infer<typeof latenessAuditSchema>;
export const latenessEnvelopeSchema = z.object({
  revision: z.number().int().positive(), players: z.record(z.string(), latenessAuditSchema),
});

/** Keep all arithmetic in the engine's precision; presentation rounds at the final boundary. */
export function settledArrivalRating(input: {
  rulesVersion?: string;
  rawEngineScore: number; raterCount: number; kickoffAt: Date;
  checkedInAt: Date | null; attendance: string;
  firstCommittedAt?: Date | null; arrangedArrivalAt?: Date | null;
  addedAfterFullTimeAt?: Date | null; excused?: boolean;
  /** Recorded so later reads and corrections know the rule; omitted only to carry a legacy audit. */
  averaging?: DayRatingAveraging;
}): LatenessRatingAudit {
  const arrivalAt = input.attendance === 'present' || input.attendance === 'late' ? input.checkedInAt : null;
  const commitment = arrivalCommitment(input, input.kickoffAt);
  const excused = input.excused === true || input.addedAfterFullTimeAt != null;
  const result = applyLatenessPenalty({
    rulesVersion: input.rulesVersion,
    rawEngineScore: input.rawEngineScore,
    rawDayScore: 20 + (input.rawEngineScore - 50) * 80 / 49,
    raterCount: input.raterCount, kickoffAt: input.kickoffAt, arrivalAt,
    arrangedArrivalAt: input.arrangedArrivalAt, commitment, excused,
  });
  return { ...result, ...(input.averaging ? { averaging: input.averaging } : {}), raterCount: input.raterCount, evidence: {
    kickoffAt: input.kickoffAt.toISOString(), arrivalAt: arrivalAt?.toISOString() ?? null,
    firstCommittedAt: input.firstCommittedAt?.toISOString() ?? null,
    arrangedArrivalAt: input.arrangedArrivalAt?.toISOString() ?? null,
    addedAfterFullTimeAt: input.addedAfterFullTimeAt?.toISOString() ?? null,
    commitment, excused,
  } };
}

export function ratingAdjustment(audit: LatenessRatingAudit): RatingAdjustment {
  return ratingAdjustmentSchema.parse(audit);
}
const points = (number: number) => String(Math.round(number * 100) / 100);
export function latenessSummary(result: RatingAdjustment | null | undefined): string | null {
  if (!result) return null;
  // `walk_in` exempts a commitment from a penalty, even if they never arrived. A recorded
  // arrival yields minutesLate (including zero); the reason alone must not claim attendance.
  if (result.reason === 'walk_in') return result.minutesLate != null ? 'Joined on the day' : null;
  if (result.reason === 'excused') return 'Added after full time';
  return result.penalty > 0 ? `Late ${result.minutesLate} min · -${points(result.penalty)}` : null;
}
export function latenessDetails(result: RatingAdjustment | null | undefined): string | null {
  return result && result.penalty > 0
    ? `Before lateness ${Math.round(result.rawDayScore)} · Late deduction ${points(result.penalty)}${result.latenessRestored ? ` · Lateness restored +${points(result.latenessRestored)} day-rating points` : ''} · On the day ${Math.round(result.adjustedDayScore + (result.latenessRestored ?? 0))}`
    : null;
}
export { LATENESS_RULES_VERSION };
