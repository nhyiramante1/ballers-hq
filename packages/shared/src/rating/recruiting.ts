import { computePlayerRating, type MatchRatingAggregate } from './index';
import { MIN_RATERS_TO_APPLY, RATING_WINDOW_MATCHES } from '../types';

/** Overall engine-rating points, not stars or day-score points. Board #363. */
export const RECRUIT_RESTORE_POINTS = 2;
export const RECRUITER_BADGE_THRESHOLD = 3;

export type RecruitRatingMatch = MatchRatingAggregate & {
  /** Original score from the latest reveal/correction audit; absent for legacy reveals. */
  rawEngineScore?: number;
};

export type RecruitingCredit = {
  baseRating: number;
  ratingWithoutLateness: number;
  latenessLost: number;
  restored: number;
  banked: number;
  rating: number;
};

/**
 * Input is chronological by match end, with the same stable tie break as the rating service.
 * Recompute both sides of the SAME qualifying window: summing per-day penalties would ignore
 * rater weighting and the prior, and could restore rating points never actually lost.
 *
 * Credits are banked: the current eligible recruit count supplies a reusable budget. Nothing
 * is spent or written to match history. Losing a recruit or rolling a late game out of the
 * window reduces the credit on the next computation; reliability is outside this calculation.
 */
export function recruitingCredit(matches: readonly RecruitRatingMatch[], qualifiedCount: number): RecruitingCredit {
  if (!Number.isSafeInteger(qualifiedCount) || qualifiedCount < 0) {
    throw new RangeError('qualifiedCount must be a non-negative safe integer');
  }
  // Validate all stored aggregates, including those outside the current window.
  const baseRating = computePlayerRating(matches);
  const window = matches.filter(match => match.raterCount >= MIN_RATERS_TO_APPLY).slice(-RATING_WINDOW_MATCHES);
  const ratingWithoutLateness = computePlayerRating(window.map(match => {
    const raw = match.rawEngineScore ?? match.score;
    if (!Number.isFinite(raw) || raw < match.score) {
      throw new RangeError('rawEngineScore cannot be below the adjusted match score');
    }
    return { score: raw, raterCount: match.raterCount };
  }));
  const latenessLost = Math.max(0, ratingWithoutLateness - baseRating);
  const budget = qualifiedCount * RECRUIT_RESTORE_POINTS;
  const restored = Math.min(budget, latenessLost);
  return {
    baseRating, ratingWithoutLateness, latenessLost, restored,
    banked: budget - restored,
    rating: Math.min(ratingWithoutLateness, baseRating + restored),
  };
}

export type EarnedPlayerBadge = 'founder' | 'recruiter';
export type BadgeEvidence = {
  isFoundingMember?: boolean;
  ogBadgeRevealedAt?: string | null;
  /** The third currently eligible recruit's qualification timestamp, computed by the server. */
  recruiterEarnedAt?: string | null;
  qualifiedCount: number;
};

/** Only achievement badges live here. Squad owner/manager marks remain role indicators. */
export function earnedPlayerBadges(evidence: BadgeEvidence): EarnedPlayerBadge[] {
  const badges: { kind: EarnedPlayerBadge; at: string }[] = [];
  if (evidence.isFoundingMember && evidence.ogBadgeRevealedAt) {
    badges.push({ kind: 'founder', at: evidence.ogBadgeRevealedAt });
  }
  if (evidence.qualifiedCount >= RECRUITER_BADGE_THRESHOLD && evidence.recruiterEarnedAt) {
    badges.push({ kind: 'recruiter', at: evidence.recruiterEarnedAt });
  }
  return badges.sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || a.kind.localeCompare(b.kind))
    .map(badge => badge.kind);
}

/** A stale choice falls back to the first earned badge; it never awards an unearned one. */
export function displayedPlayerBadge(evidence: BadgeEvidence, chosen?: EarnedPlayerBadge | null): EarnedPlayerBadge | null {
  const earned = earnedPlayerBadges(evidence);
  return chosen && earned.includes(chosen) ? chosen : earned[0] ?? null;
}
