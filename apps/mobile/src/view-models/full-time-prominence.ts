import type { MatchDetail } from '@campus-ball/shared/contract';

export const FULL_TIME_PROMINENCE_MS = 2 * 60 * 60 * 1000;
export type FullTimeProminence = 'hidden' | 'standard' | 'prominent';

/** Presentation only: elapsed time never grants a controller capability or ends a game. */
export function fullTimeProminence(
  match: Pick<MatchDetail, 'kickoffAt' | 'status' | 'endedAt' | 'viewer'>,
  now: Date,
): FullTimeProminence {
  if (match.viewer.canEndMatch !== true || match.endedAt ||
      match.status === 'completed' || match.status === 'settled' || match.status === 'cancelled') return 'hidden';
  return now.getTime() - new Date(match.kickoffAt).getTime() >= FULL_TIME_PROMINENCE_MS ? 'prominent' : 'standard';
}
