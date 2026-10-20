import type { MatchSummary } from '@campus-ball/shared/contract';

import { orderMatches, recentMatches } from './match';

export function squadMatchSections<Match extends MatchSummary>(
  matches: readonly Match[], squadId: string | null, now = new Date(),
) {
  const squadMatches = matches.filter(match => match.squad.id === squadId || match.awaySquad?.id === squadId);
  const ordered = orderMatches(squadMatches);
  return { next: ordered[0] ?? null, upcoming: ordered.slice(1), recent: recentMatches(squadMatches, now) };
}

export function squadDetailIds(matches: readonly MatchSummary[], squadId: string | null): string[] {
  const next = squadMatchSections(matches, squadId).next;
  return next ? [next.id] : [];
}
