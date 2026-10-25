import type { MatchDetail } from '@campus-ball/shared/contract';
import { createRevealedMatchApi } from './revealed-match';

export async function gameTeamFixture(count = 14): Promise<MatchDetail> {
  const [match] = await createRevealedMatchApi().listMatches();
  const template = match!.players[0]!;
  return { ...match!, ratingsRevealedAt: new Date(Date.now() - 1000).toISOString(),
    players: Array.from({ length: count }, (_, i) => ({ ...template, id: `player-${i}`, userId: `user-${i}`,
      displayName: `Player ${i}`, rating: 51, jerseyNo: i + 1, team: 'a', displayedBadge: null,
      lineupSlot: { position: (['gk', 'def', 'def', 'mid', 'mid', 'mid', 'fwd'] as const)[i % 7]!, ordinal: i + 1 },
      preferredPositions: ['fwd'] })),
    dayRanking: Array.from({ length: count }, (_, i) => ({ matchPlayerId: `player-${i}`, userId: `user-${i}`,
      displayName: `Player ${i}`, rank: i + 1, score: 9.9 - i / 10, hidden: false, isViewer: i === 0 })),
  };
}
