import { and, eq, inArray, ne } from 'drizzle-orm';
import { events, ratings, type Db } from '@campus-ball/db';
import type { MatchDetail } from '@campus-ball/shared/contract';
import { engineScoreToRatingStars, recapRatingsForMatch, settledRecapDayScores } from '@campus-ball/shared/rating';
import { dayRatingPreferences } from '../profile/day-rating';

export async function loadRecapRatings(db: Db, match: Pick<MatchDetail, 'id' | 'status' | 'ratingsRevealedAt' | 'players'>, now: Date, viewerId?: string) {
  if (!['completed', 'settled'].includes(match.status) || match.ratingsRevealedAt == null ||
    !Number.isFinite(Date.parse(match.ratingsRevealedAt)) || Date.parse(match.ratingsRevealedAt) > now.getTime()) return [];
  const [received, audits] = await Promise.all([
    db.select({ raterId: ratings.raterId, rateeId: ratings.rateeId, overall: ratings.overall }).from(ratings)
      .where(and(eq(ratings.matchId, match.id), ne(ratings.raterId, ratings.rateeId))),
    db.select({ payload: events.payload }).from(events).where(and(eq(events.matchId, match.id),
      inArray(events.kind, ['rating.lateness.applied', 'rating.lateness.corrected']))),
  ]);
  const preferences = await dayRatingPreferences(db, match.players.flatMap(player => player.userId ? [player.userId] : []));
  const visibleMatch = { ...match, players: match.players.filter(player => player.userId === viewerId || !player.userId || preferences.get(player.userId) !== false) };
  return recapRatingsForMatch(visibleMatch, received.map(rating => ({
    raterId: rating.raterId, rateeId: rating.rateeId, stars: engineScoreToRatingStars(rating.overall),
  })), settledRecapDayScores(audits.map(audit => audit.payload)), now);
}
