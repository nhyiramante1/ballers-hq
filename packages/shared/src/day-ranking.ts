import { MIN_RATERS_TO_APPLY } from './types';
import type { MatchDetail, MatchPlayer } from './contract';
import { engineScoreToRatingStars, LEGACY_DAY_RATING_AVERAGING, matchRatingMean } from './rating';

export type DayRankingCandidate = {
  matchPlayerId: string; userId: string | null; displayName: string;
  score: number | null; raterCount: number; played: boolean;
  showDayRating?: boolean; visible?: boolean;
};

/** Rank before redaction: hiding a score never changes anyone's place. */
export function buildDayRanking(candidates: readonly DayRankingCandidate[], viewerId: string | null): NonNullable<MatchDetail['dayRanking']> {
  const qualified = (row: DayRankingCandidate) => row.raterCount >= MIN_RATERS_TO_APPLY && row.score !== null;
  const ordered = candidates.filter(row => row.played && row.raterCount > 0)
    .sort((a, b) => Number(qualified(b)) - Number(qualified(a)) ||
      (qualified(a) ? b.score! - a.score! : 0) || a.matchPlayerId.localeCompare(b.matchPlayerId));
  let rank = 0;
  return ordered.map((row, index) => {
    if (qualified(row) && (index === 0 || row.score !== ordered[index - 1]!.score)) rank = index + 1;
    const isViewer = row.userId !== null && row.userId === viewerId;
    const hidden = row.showDayRating === false;
    return { matchPlayerId: row.matchPlayerId, userId: row.userId, displayName: row.displayName,
      rank: qualified(row) ? rank : null, score: qualified(row) && (!hidden || isViewer) ? row.score : null,
      hidden, isViewer, visible: row.visible !== false || isViewer };
  }).filter(row => row.visible).map(({ visible: _visible, ...row }) => row);
}

export function dayRankingForMatch(
  match: Pick<MatchDetail, 'status' | 'ratingsRevealedAt'> & { players: Pick<MatchPlayer, 'id' | 'userId' | 'displayName' | 'isVerified' | 'checkedInAt' | 'attendance'>[] },
  ratings: readonly { raterId: string; rateeId: string; overall: number }[],
  viewerId: string | null,
  preferences: ReadonlyMap<string, boolean> = new Map(),
  settledScores: ReadonlyMap<string, number> = new Map(),
  now = new Date(),
): MatchDetail['dayRanking'] {
  const reveal = match.ratingsRevealedAt ? Date.parse(match.ratingsRevealedAt) : NaN;
  if (!['completed', 'settled'].includes(match.status) || !Number.isFinite(reveal) || reveal > now.getTime()) return null;
  return buildDayRanking(match.players.map(player => {
    const distinct = new Map(ratings.filter(row => row.rateeId === player.userId && row.raterId !== row.rateeId)
      .map(row => [row.raterId, engineScoreToRatingStars(row.overall)]));
    const values = [...distinct.values()];
    // Only a reveal with no recorded audit reaches this: before #328, so the plain mean.
    const average = values.length ? Math.round(matchRatingMean(values, LEGACY_DAY_RATING_AVERAGING, 'stars') * 10) / 10 : null;
    const settled = player.userId ? settledScores.get(player.userId) : undefined;
    return { matchPlayerId: player.id, userId: player.userId, displayName: player.displayName,
      score: settled !== undefined ? settled / 10 : average === null ? null : Math.round(average * 20) / 10,
      raterCount: values.length, showDayRating: player.userId ? preferences.get(player.userId) : true,
      played: player.isVerified && (player.checkedInAt !== null || player.attendance === 'present' || player.attendance === 'late') };
  }), viewerId);
}
