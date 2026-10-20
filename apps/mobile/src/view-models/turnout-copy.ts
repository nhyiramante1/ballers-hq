import type { MatchCounts } from '@campus-ball/shared/contract';

/** Estimates and additional players are explanations, not headcounts to add together. */
export function turnoutNotes(counts: MatchCounts): string {
  return [
    counts.expectedTurnout === null ? null : `About ${Math.round(counts.expectedTurnout)} expected, from show rates`,
    (counts.comingLater ?? 0) > 0 ? `${counts.comingLater} more coming late` : null,
    counts.guestsPending > 0 ? `${counts.guestsPending} ${counts.guestsPending === 1 ? 'guest' : 'guests'} awaiting approval` : null,
  ].filter(Boolean).join(' · ');
}

export function moreToLock(remaining: number): string {
  return `${remaining} more to lock`;
}
