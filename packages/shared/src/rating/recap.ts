import { z } from 'zod';
import type { MatchDetail } from '../contract';
import { MIN_RATERS_TO_APPLY } from '../types';
import { LEGACY_DAY_RATING_AVERAGING, matchRatingMean } from './match-mean';

const settledScoresSchema = z.object({
  revision: z.number().int().positive(),
  players: z.record(z.string(), z.object({ adjustedDayScore: z.number().min(20).max(100) })),
});

export function settledRecapDayScores(payloads: readonly unknown[]): ReadonlyMap<string, number> {
  const scores = new Map<string, number>();
  const envelopes = payloads.flatMap(payload => {
    const parsed = settledScoresSchema.safeParse(payload);
    return parsed.success ? [parsed.data] : [];
  }).sort((left, right) => left.revision - right.revision);
  for (const envelope of envelopes) {
    for (const [userId, audit] of Object.entries(envelope.players)) scores.set(userId, audit.adjustedDayScore);
  }
  return scores;
}

export function recapRatingsForMatch(
  match: Pick<MatchDetail, 'status' | 'ratingsRevealedAt' | 'players'>,
  ratings: readonly { raterId: string; rateeId: string; stars: number }[],
  settledScores: ReadonlyMap<string, number> = new Map(),
  now = new Date(),
): NonNullable<MatchDetail['recapRatings']> {
  const revealed = match.ratingsRevealedAt == null ? NaN : Date.parse(match.ratingsRevealedAt);
  if (!['completed', 'settled'].includes(match.status) || !Number.isFinite(revealed) || revealed > now.getTime()) return [];
  const byRatee = new Map<string, Map<string, number>>();
  for (const rating of ratings) {
    if (rating.raterId === rating.rateeId || !Number.isFinite(rating.stars) || rating.stars < 1 || rating.stars > 5) continue;
    const received = byRatee.get(rating.rateeId) ?? new Map<string, number>();
    received.set(rating.raterId, rating.stars);
    byRatee.set(rating.rateeId, received);
  }
  return match.players.flatMap(player => {
    if (!player.userId || !player.isVerified ||
      (player.checkedInAt === null && player.attendance !== 'present' && player.attendance !== 'late')) return [];
    const received = [...(byRatee.get(player.userId)?.values() ?? [])];
    if (received.length < MIN_RATERS_TO_APPLY) return [];
    // A recorded reveal supplies `settled`; only a reveal from before #328 falls back, to its plain mean.
    const averageStars = Math.round(matchRatingMean(received, LEGACY_DAY_RATING_AVERAGING, 'stars') * 10) / 10;
    const settled = settledScores.get(player.userId);
    const dayRating = settled !== undefined && Number.isFinite(settled) && settled >= 20 && settled <= 100
      ? Math.round(settled) : Math.round(averageStars * 20);
    return [{ playerId: player.id, dayRating }];
  });
}
