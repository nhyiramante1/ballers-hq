import type { MatchSummary, PlayerSummary } from '@campus-ball/shared/contract';

import { hasPlayedEvidence } from '@/view-models/home-history';
import { showRateCopy } from '@/view-models/player';

import { RATING_WINDOW_MS } from '@campus-ball/shared';
export const HOME_RESULT_STRIP_WINDOW_MS = 72 * 60 * 60_000;

type EndableMatch = Pick<MatchSummary, 'kickoffAt' | 'durationMin'> & Partial<Pick<MatchSummary, 'endedAt' | 'ratingsRevealAt'>>;

export function resultRevealAt(match: EndableMatch): Date {
  return match.ratingsRevealAt ? new Date(match.ratingsRevealAt) : new Date(resultEndsAt(match).getTime() + RATING_WINDOW_MS);
}

/** A host's recorded full time when there is one, else the scheduled end. */
export function resultEndsAt(match: EndableMatch): Date {
  if (match.endedAt) return new Date(match.endedAt);
  return new Date(new Date(match.kickoffAt).getTime() + match.durationMin * 60_000);
}

/** One most recently finished game with participation; an older reveal never selects its artwork. */
export function latestHomeResult<T extends MatchSummary>(
  matches: readonly T[],
  _hasUpcoming: boolean,
  now: Date = new Date(),
): T | null {
  // **The most recent finished match leads, from full time** (owner, 2026-10-14: Home showed
  // yesterday's revealed game while today's was waiting for its reveal). A completed match's card
  // says "Ratings are open". #268 keeps one latest played card regardless of age.
  return [...matches]
    // #270 contract first (not played, or nobody present at close), then #268's evidence gate for
    // finished matches whose attendance has not closed yet.
    .filter(match => !match.notPlayedAt && !match.attendanceUnrecorded)
    .filter((match) => (match.status === 'completed' || match.status === 'settled') && hasPlayedEvidence(match))
    .filter((match) => {
      const ended = resultEndsAt(match).getTime();
      return now.getTime() >= ended;
    })
    .sort((a, b) => resultEndsAt(b).getTime() - resultEndsAt(a).getTime())[0] ?? null;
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

/** The strip's score, without status words; pending is its own small tag beside it. */
export function resultScore(match: Pick<MatchSummary, 'result'>): string {
  const result = shownResult(match);
  if (!result) return 'Full time';
  if (result.homeScore !== null && result.awayScore !== null) return `${result.homeScore}:${result.awayScore}`;
  if (result.forfeitedSide === 'both') return 'Double forfeit';
  return 'Walkover';
}

/** Numeric score only, with the same pending/final and dispute gate as the result card. */
export function resultReportedScore(match: Pick<MatchSummary, 'result'>): string | null {
  const result = shownResult(match);
  return result?.homeScore != null && result.awayScore != null ? `${result.homeScore}:${result.awayScore}` : null;
}

/** True while the shown score can still be disputed. */
export function resultPending(match: Pick<MatchSummary, 'result'>): boolean {
  return shownResult(match)?.status === 'pending';
}

/** Changes whenever the card image would: lets the app refetch instead of showing a cached card. */
export function resultCardVersion(match: Pick<MatchSummary, 'resultCardVersion'>): string | undefined {
  return match.resultCardVersion ?? undefined;
}

/** The strip's title: who played. The score sits under it, so the title never repeats it. */
export function resultHeadline(match: Pick<MatchSummary, 'result' | 'squad' | 'awaySquad' | 'opponentName'>): string {
  const away = match.awaySquad?.name ?? match.opponentName ?? null;
  return away === null ? `${match.squad.name}: ratings are out` : `${match.squad.name} v ${away}`;
}

export type YourRun = { streak: number; headline: string; showRate: string };

export function yourRun(
  viewer: Pick<PlayerSummary, 'matchesPlayed' | 'showRate'> | null,
  matches: readonly MatchSummary[],
): YourRun | null {
  if (!viewer) return null;
  const played = [...matches]
    // #270 contract first (not played, or nobody present at close), then #268's evidence gate for
    // finished matches whose attendance has not closed yet.
    .filter(match => !match.notPlayedAt && !match.attendanceUnrecorded)
    .filter((match) => (match.status === 'completed' || match.status === 'settled') && hasPlayedEvidence(match))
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
