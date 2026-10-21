import { ratings, type Db } from '@campus-ball/db';
import { eq } from 'drizzle-orm';
import type { MatchDetail } from '@campus-ball/shared/contract';
import { dayRankingForMatch } from '@campus-ball/shared/day-ranking';
import { dayRatingPreferences } from '../profile/day-rating';
import { loadLatenessAudits } from '../rating/lateness';

export async function loadDayRanking(db: Db, match: Pick<MatchDetail, 'id' | 'status' | 'ratingsRevealedAt' | 'players'>, viewerId: string, now: Date) {
  const reveal = match.ratingsRevealedAt ? Date.parse(match.ratingsRevealedAt) : NaN;
  if (!['completed', 'settled'].includes(match.status) || !Number.isFinite(reveal) || reveal > now.getTime()) return null;
  const [received, preferences, audits] = await Promise.all([
    db.select({ raterId: ratings.raterId, rateeId: ratings.rateeId, overall: ratings.overall }).from(ratings).where(eq(ratings.matchId, match.id)),
    dayRatingPreferences(db, match.players.flatMap(player => player.userId ? [player.userId] : [])),
    loadLatenessAudits(db, match.id),
  ]);
  return dayRankingForMatch(match, received, viewerId, preferences, new Map([...audits].map(([id, audit]) => [id, audit.adjustedDayScore])), now);
}
