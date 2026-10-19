import type { MatchDetail, MatchSummary } from '@campus-ball/shared/contract';

export const HOME_HISTORY_PAGE_SIZE = 4;

/** Participation, including a vouch; RSVP alone never proves that a game happened. */
export function hasPlayedEvidence(match: Pick<MatchSummary, 'viewer'> & Partial<Pick<MatchSummary, 'counts'>> & { players?: MatchDetail['players'] }): boolean {
  return (match.counts?.checkedIn ?? 0) > 0
    || match.viewer.attendance === 'present' || match.viewer.attendance === 'late'
    || (match.players?.some(player => player.checkedInAt != null || player.attendance === 'present' || player.attendance === 'late') ?? false);
}

/** Home is the route back to every finished game, with no age cutoff. */
export function homeHistory<T extends MatchSummary>(matches: readonly T[], featuredId?: string): T[] {
  return matches.filter(match => ['completed', 'settled', 'cancelled'].includes(match.status) && match.id !== featuredId)
    .sort((a, b) => Date.parse(b.kickoffAt) - Date.parse(a.kickoffAt) || a.id.localeCompare(b.id));
}
