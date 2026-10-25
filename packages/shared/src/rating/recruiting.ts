import { computePlayerRating, type MatchRatingAggregate } from './index';
import { MAX_RATING, MIN_RATING, MIN_RATERS_TO_APPLY, RATING_WINDOW_MATCHES } from '../types';

/** Day-rating points returned per eligible recruit. Board #375. */
export const RECRUIT_RESTORE_POINTS = 2;
export const RECRUITER_BADGE_THRESHOLD = 2;
export const RECRUIT_CLAWBACK_DAYS = 7;
export const RECRUIT_CLAWBACK_MS = RECRUIT_CLAWBACK_DAYS * 24 * 60 * 60 * 1000;
const ENGINE_PER_DAY_POINT = (MAX_RATING - MIN_RATING) / 80;

export function recruitRewardEligible(input: { qualifiedAt: string | null; now: Date;
  suspended: boolean; hasAccount: boolean; hasSquad: boolean; earlyExit?: boolean }): boolean {
  return Boolean(input.qualifiedAt && !input.suspended && !input.earlyExit &&
    (input.now.getTime() - Date.parse(input.qualifiedAt) >= RECRUIT_CLAWBACK_MS || (input.hasAccount && input.hasSquad)));
}

export type RecruitRatingMatch = MatchRatingAggregate & {
  matchId?: string;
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
  overallRestored: number;
  restoredByMatch: Record<string, number>;
  invitesToNextRating: number | null;
  targetRating: number | null;
  invitesToRecoverAll: number;
};

/**
 * Input is chronological by match end, with the same stable tie break as the rating service.
 * Return day points to the newest late games first, then run the normal weighted formula.
 * Stored history remains immutable; only the player's private day presentation is restored.
 *
 * Credits are banked: the current eligible recruit count supplies a reusable budget. Nothing
 * is spent or written to match history. Losing a recruit or rolling a late game out of the
 * window reduces the credit on the next computation; reliability is outside this calculation.
 */
export function recruitingCredit(matches: readonly RecruitRatingMatch[], qualifiedCount: number,
  authoritativeBase?: number): RecruitingCredit {
  if (!Number.isSafeInteger(qualifiedCount) || qualifiedCount < 0) {
    throw new RangeError('qualifiedCount must be a non-negative safe integer');
  }
  // Validate all stored aggregates, including those outside the current window.
  const computedBase = computePlayerRating(matches);
  const baseRating = authoritativeBase ?? computedBase;
  const window = matches.filter(match => match.raterCount >= MIN_RATERS_TO_APPLY).slice(-RATING_WINDOW_MATCHES);
  const losses = window.map(match => {
    const raw = match.rawEngineScore ?? match.score;
    if (!Number.isFinite(raw) || raw < match.score) {
      throw new RangeError('rawEngineScore cannot be below the adjusted match score');
    }
    computePlayerRating([{ score: raw, raterCount: match.raterCount }]);
    const loss = (raw - match.score) / ENGINE_PER_DAY_POINT;
    // Undo floating-point subtraction noise without rounding genuine fractional penalties.
    return Math.abs(loss - Math.round(loss)) < 1e-9 ? Math.round(loss) : loss;
  });
  const totalLoss = losses.reduce((sum, loss) => sum + loss, 0);
  // Fractional losses can add to an integer with subtraction noise even when
  // neither individual loss is integral (e.g. 6.75 + 7.25). Do not ask for a
  // phantom extra recruit at that aggregate boundary.
  const latenessLost = Math.abs(totalLoss - Math.round(totalLoss)) < 1e-9 ? Math.round(totalLoss) : totalLoss;
  const budget = qualifiedCount * RECRUIT_RESTORE_POINTS;
  const restored = Math.min(budget, latenessLost);
  const project = (dayBudget: number) => {
    let left = dayBudget;
    const allocations = losses.map(() => 0);
    for (let i = window.length - 1; i >= 0; i--) {
      allocations[i] = Math.min(left, losses[i]!);
      left -= allocations[i]!;
    }
    const rating = Math.min(MAX_RATING, baseRating + (computePlayerRating(window.map((match, i) => ({
      score: Math.min(match.rawEngineScore ?? match.score, match.score + allocations[i]! * ENGINE_PER_DAY_POINT),
      raterCount: match.raterCount,
    }))) - computedBase));
    return { rating, allocations };
  };
  const current = project(restored);
  const ratingWithoutLateness = project(latenessLost).rating;
  const invitesToRecoverAll = Math.ceil(Math.max(0, latenessLost - restored) / RECRUIT_RESTORE_POINTS);
  const next = Math.floor(current.rating) + 1;
  let invitesToNextRating: number | null = null;
  // Monotone projection, bounded logarithmic search even for imported large histories.
  if (invitesToRecoverAll > 0 && ratingWithoutLateness >= next) {
    let low = 1, high = invitesToRecoverAll;
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (project(Math.min(latenessLost, budget + mid * RECRUIT_RESTORE_POINTS)).rating >= next) high = mid;
      else low = mid + 1;
    }
    invitesToNextRating = low;
  }
  return {
    baseRating, ratingWithoutLateness, latenessLost, restored,
    banked: budget - restored,
    rating: current.rating, overallRestored: current.rating - baseRating,
    restoredByMatch: Object.fromEntries(window.flatMap((match, i) => match.matchId ? [[match.matchId, current.allocations[i]!]] : [])),
    invitesToNextRating, targetRating: invitesToNextRating === null ? null : next, invitesToRecoverAll,
  };
}

export type EarnedPlayerBadge = 'founder' | 'recruiter';
export type BadgeEvidence = {
  isFoundingMember?: boolean;
  ogBadgeRevealedAt?: string | null;
  /** The threshold recruit's qualification timestamp, computed by the server. */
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
