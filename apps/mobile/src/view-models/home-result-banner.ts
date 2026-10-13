import type { MatchSummary, PlayerSummary } from '@campus-ball/shared/contract';

import { showRateCopy } from '@/view-models/player';

const RATING_WINDOW_MS = 24 * 60 * 60_000;
export const HOME_RESULT_STRIP_WINDOW_MS = 72 * 60 * 60_000;

export function resultRevealAt(match: Pick<MatchSummary, 'kickoffAt' | 'durationMin'>): Date {
  return new Date(new Date(match.kickoffAt).getTime() + match.durationMin * 60_000 + RATING_WINDOW_MS);
}

/** Latest public final. With another match ahead, Last time expires 72 hours after reveal. */
export function latestHomeResult<T extends MatchSummary>(
  matches: readonly T[],
  hasUpcoming: boolean,
  now: Date = new Date(),
): T | null {
  return [...matches]
    .filter((match) => match.status === 'settled' && match.result?.status === 'final')
    .filter((match) => {
      const revealed = resultRevealAt(match).getTime();
      return now.getTime() >= revealed && (!hasUpcoming || now.getTime() <= revealed + HOME_RESULT_STRIP_WINDOW_MS);
    })
    .sort((a, b) => resultRevealAt(b).getTime() - resultRevealAt(a).getTime())[0] ?? null;
}

export function canCallNextFromResult(match: Pick<MatchSummary, 'viewer'>): boolean {
  return match.viewer.canManageMatch === true;
}

export function resultScore(match: Pick<MatchSummary, 'result'>): string {
  const result = match.result;
  if (!result || result.status !== 'final') return 'Final result';
  if (result.homeScore !== null && result.awayScore !== null) return `${result.homeScore}:${result.awayScore}`;
  if (result.forfeitedSide === 'both') return 'Double forfeit';
  return 'Walkover';
}

export function resultHeadline(match: Pick<MatchSummary, 'result' | 'squad' | 'awaySquad' | 'opponentName'>): string {
  const away = match.awaySquad?.name ?? match.opponentName ?? 'The opposition';
  if (match.result?.outcome === 'home_win') return `${match.squad.name} take the last one`;
  if (match.result?.outcome === 'away_win') return `${away} take the last one`;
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
    if (match.viewer.attendance === 'present' || match.viewer.attendance === 'late') streak += 1;
    else break;
  }
  return {
    streak,
    headline: streak > 0 ? `${streak} in a row` : `${viewer.matchesPlayed} played`,
    showRate: showRateCopy(viewer.showRate, viewer.matchesPlayed),
  };
}
