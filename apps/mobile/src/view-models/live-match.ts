import { matchScheduledEnd } from '@campus-ball/shared/match-rules';

/**
 * **A match screen that is open while the ball is rolling keeps itself current.**
 *
 * Owner, 2026-09-22: the manager rearranges the side during the match so the bench can see it. The
 * writes were already allowed through the match — the lineup closes at the *scheduled end*, not at
 * kickoff — but a screen that is already open never reloads, so a substitute watching from the
 * touchline saw whatever was true when they opened it.
 *
 * **Only between kickoff and the scheduled end.** Before kickoff nothing is changing fast enough to
 * be worth a timer, and after the end the lineup is closed to writes, so polling could only find the
 * same answer. The same boundary as check-in and the lineup itself: one instant, three rules.
 *
 * **Twenty seconds.** A substitution is news in the seconds after it happens, not the milliseconds;
 * this costs a viewer three requests a minute while they are actually watching a match, and nothing
 * at all the rest of the time.
 */
export const LIVE_REFRESH_MS = 20_000;

export type LiveLineupRevisionSource = 'focus' | 'manual' | 'notification' | 'live' | 'mutation';

/**
 * Remembers the newest lineup revision and distinguishes somebody else's live change from one the
 * viewer just made. A mutation must advance the baseline too; otherwise the next poll would report
 * the viewer's own save as "Lineup updated just now".
 */
export function createLiveLineupRevisionTracker() {
  let seenRevision: number | null = null;

  return {
    observe(source: LiveLineupRevisionSource, revision: number): boolean {
      const changedByLivePoll = source === 'live'
        && seenRevision !== null
        && revision !== seenRevision;
      seenRevision = revision;
      return changedByLivePoll;
    },
  };
}

/** Kept short so a real change is visible, and never claims freshness the screen does not have. */
const JUST_NOW_MS = 90_000;

type LiveMatch = {
  kickoffAt: string;
  durationMin: number;
  status: string;
};

/** How often this match should reload itself, or `null` when it should sit still. */
export function liveRefreshMs(match: LiveMatch, now: Date): number | null {
  if (match.status === 'cancelled') return null;
  const kickoff = new Date(match.kickoffAt);
  if (Number.isNaN(kickoff.getTime())) return null;
  if (now < kickoff) return null;
  if (now >= matchScheduledEnd(kickoff, match.durationMin)) return null;
  return LIVE_REFRESH_MS;
}

/**
 * The line that tells a watcher the picture in front of them just moved.
 *
 * Returns `null` rather than a stale reassurance: a note saying "updated" that outlives the update
 * is worse than no note, because the next change would be indistinguishable from it.
 */
export function liveUpdateNotice(changedAt: Date | null | undefined, now: Date): string | null {
  // `undefined` as well as `null`: the value crosses a hook seam that tests and older callers mock,
  // and a missing timestamp means the same thing as no change — say nothing.
  if (!(changedAt instanceof Date) || Number.isNaN(changedAt.getTime())) return null;
  const elapsed = now.getTime() - changedAt.getTime();
  if (elapsed < 0 || elapsed > JUST_NOW_MS) return null;
  return 'Lineup updated just now';
}
