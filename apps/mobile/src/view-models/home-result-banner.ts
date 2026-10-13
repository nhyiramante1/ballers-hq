import type { MatchSummary, PlayerSummary } from '@campus-ball/shared/contract';

import { showRateCopy } from '@/view-models/player';

const RATING_WINDOW_MS = 24 * 60 * 60_000;
export const HOME_RESULT_STRIP_WINDOW_MS = 72 * 60 * 60_000;

export function resultRevealAt(match: Pick<MatchSummary, 'kickoffAt' | 'durationMin'>): Date {
  return new Date(new Date(match.kickoffAt).getTime() + match.durationMin * 60_000 + RATING_WINDOW_MS);
}

/**
 * Latest match whose ratings are out. **Every settled match qualifies, not only a final result**
 * (Claude OG at merge, 2026-10-13): most games are single-squad with no result at all, and a reported
 * score sits pending for days, so a final-only rule would almost never show the banner. The Poster
 * itself already says PENDING, FULL TIME or the final score. With another match ahead, Last time
 * expires 72 hours after reveal.
 */
export function latestHomeResult<T extends MatchSummary>(
  matches: readonly T[],
  hasUpcoming: boolean,
  now: Date = new Date(),
): T | null {
  return [...matches]
    .filter((match) => match.status === 'settled')
    .filter((match) => {
      const revealed = resultRevealAt(match).getTime();
      return now.getTime() >= revealed && (!hasUpcoming || now.getTime() <= revealed + HOME_RESULT_STRIP_WINDOW_MS);
    })
    .sort((a, b) => resultRevealAt(b).getTime() - resultRevealAt(a).getTime())[0] ?? null;
}

export function canCallNextFromResult(match: Pick<MatchSummary, 'viewer'>): boolean {
  return match.viewer.canManageMatch === true;
}

/** A reported result the Poster also shows: final, or pending inside its dispute window. */
function shownResult(match: Pick<MatchSummary, 'result'>) {
  const result = match.result;
  if (!result || (result.status !== 'final' && result.status !== 'pending')) return null;
  return result.outcome === null && result.forfeitedSide !== 'both' ? null : result;
}

export function resultScore(match: Pick<MatchSummary, 'result'>): string {
  const result = shownResult(match);
  if (!result) return 'Full time';
  if (result.homeScore !== null && result.awayScore !== null) {
    return `${result.homeScore}:${result.awayScore}${result.status === 'pending' ? ' pending' : ''}`;
  }
  if (result.forfeitedSide === 'both') return 'Double forfeit';
  return 'Walkover';
}

export function resultHeadline(match: Pick<MatchSummary, 'result' | 'squad' | 'awaySquad' | 'opponentName'>): string {
  const away = match.awaySquad?.name ?? match.opponentName ?? null;
  if (away === null) return `${match.squad.name}: ratings are out`;
  const result = shownResult(match);
  if (!result) return `${match.squad.name} v ${away}: ratings are out`;
  if (result.outcome === 'home_win') return `${match.squad.name} take the last one`;
  if (result.outcome === 'away_win') return `${away} take the last one`;
  return `${match.squad.name} and ${away} finish level`;
}

export type YourRun = { streak: number; headline: string; showRate: string };

export function yourRun(
  viewer: Pick<PlayerSummary, 'matchesPlayed' | 'showRate'> | null,
  matches: readonly MatchSummary[],
): YourRun | null {
  if (!viewer) return null;
  const played = [...matches]
    .filter((match) => match.status === 'completed' || match.status === 'settled')
    .sort((a, b) => new Date(b.kickoffAt).getTime() - new Date(a.kickoffAt).getTime());
  let streak = 0;
  for (const match of played) {
    // Only an absence breaks the run; a match the viewer was not marked in (never joined, dropped
    // out in time) is skipped rather than counted against them.
    if (match.viewer.attendance === 'present' || match.viewer.attendance === 'late') streak += 1;
    else if (match.viewer.attendance === 'no_show') break;
  }
  return {
    streak,
    headline: streak > 0 ? `${streak} in a row` : `${viewer.matchesPlayed} played`,
    showRate: showRateCopy(viewer.showRate, viewer.matchesPlayed),
  };
}
