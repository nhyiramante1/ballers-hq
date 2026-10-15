import { countsAsConfirmed } from '@campus-ball/shared/match-rules';
import type { MatchDetail } from '@campus-ball/shared/contract';

import { benchPlayers } from './bench';
import { ownSidePlayers, viewedSquadId } from './lineup-view';

export const WEB_WIDE_LAYOUT_MIN_WIDTH = 1024;
export const WEB_WIDE_LAYOUT_MAX_WIDTH = 1220;
export const WEB_CONTEXT_COLUMN_WIDTH = 330;

export function homeMatchUsesColumns(cardWidth: number): boolean {
  return cardWidth >= 760;
}

export function usesWideWebLayout(platform: string, width: number): boolean {
  return platform === 'web' && width >= WEB_WIDE_LAYOUT_MIN_WIDTH;
}

export function homeWideSquad(
  match: MatchDetail,
  viewerId: string | null,
): { id: string; name: string; confirmed: number; bench: number } {
  const squadId = viewedSquadId(match, viewerId);
  const squad = squadId === (match.awaySquad?.id ?? null) ? match.awaySquad : match.squad;
  const players = ownSidePlayers(match, viewerId);
  return {
    id: squad?.id ?? match.squad.id,
    name: squad?.name ?? match.squad.name,
    confirmed: players.filter(countsAsConfirmed).length,
    bench: benchPlayers(players).length,
  };
}
