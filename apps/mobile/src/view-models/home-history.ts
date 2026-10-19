import type { MatchDetail, MatchSummary } from '@campus-ball/shared/contract';

export const HOME_HISTORY_PAGE_SIZE = 4;

/**
 * Participation, including a vouch; RSVP alone never proves that a game happened.
 *
 * **#279 fix 1: Home now calls this on summaries, which carry no `players`.** `counts.checkedIn`
 * counts taps at the pitch only, so a match whose attendance was recorded by the host, a vouch or
 * attendance repair — and nobody tapped — read as unplayed, and dropped off the timeline, the
 * result banner and the reveal for anyone not personally marked present. `counts.attended` is the
 * summary's answer to the same `players` scan below, counted over the same projected roster, so a
 * summary and its own detail agree. The `players` branch stays for callers holding a detail.
 */
export function hasPlayedEvidence(match: Pick<MatchSummary, 'viewer'> & Partial<Pick<MatchSummary, 'counts'>> & { players?: MatchDetail['players'] }): boolean {
  return (match.counts?.checkedIn ?? 0) > 0
    || (match.counts?.attended ?? 0) > 0
    || match.viewer.attendance === 'present' || match.viewer.attendance === 'late'
    || (match.players?.some(player => player.checkedInAt != null || player.attendance === 'present' || player.attendance === 'late') ?? false);
}

/** Home is the route back to every finished game, with no age cutoff. */
export function homeHistory<T extends MatchSummary>(matches: readonly T[], featuredId?: string): T[] {
  return matches.filter(match => ['completed', 'settled', 'cancelled'].includes(match.status) && match.id !== featuredId)
    .sort((a, b) => Date.parse(b.kickoffAt) - Date.parse(a.kickoffAt) || a.id.localeCompare(b.id));
}
