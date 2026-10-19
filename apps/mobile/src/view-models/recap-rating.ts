import type { MatchDetail } from '@campus-ball/shared/contract';

export function recapDayRating(match: MatchDetail, playerId: string, now = new Date()): number | undefined {
  const revealed = match.ratingsRevealedAt == null ? NaN : Date.parse(match.ratingsRevealedAt);
  if (!['completed', 'settled'].includes(match.status) || !Number.isFinite(revealed) || revealed > now.getTime()) return undefined;
  const dayRating = match.recapRatings?.find(rating => rating.playerId === playerId)?.dayRating;
  return dayRating !== undefined && Number.isInteger(dayRating) && dayRating >= 20 && dayRating <= 100 ? dayRating : undefined;
}
