import { lineupClosesAt, matchScheduledEnd } from '@campus-ball/shared/match-rules';

/**
 * **A match screen that is open while the ball is rolling keeps itself current.**
 *
 * Owner, 2026-09-22: the manager rearranges the side during the match so the bench can see it. The
 * writes remain allowed through the match and its twenty-minute lineup grace window, but a screen
 * that is already open never reloads, so a substitute watching from the
 * touchline saw whatever was true when they opened it.
 *
 * Poll until the lineup closes: twenty minutes after the end (a host's full time, else the
 * scheduled end). Check-in closes at the same instant.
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
  endedAt?: string | null;
  status: string;
  ratingsRevealedAt?: string | null;
  viewer?: { canEditLineup?: boolean; isHost?: boolean };
  lineup?: { controllerEditingClosesAt?: string | null };
};

function actualEnd(match: LiveMatch): Date | null {
  return match.endedAt ? new Date(match.endedAt) : null;
}

/** How often this match should reload itself, or `null` when it should sit still. */
export function liveRefreshMs(match: LiveMatch, now: Date): number | null {
  if (match.status === 'cancelled') return null;
  const kickoff = new Date(match.kickoffAt);
  if (Number.isNaN(kickoff.getTime())) return null;
  if (now < kickoff) return null;
  if (now >= lineupClosesAt(kickoff, match.durationMin, actualEnd(match))) return null;
  return LIVE_REFRESH_MS;
}

/** Editor time gate, independent of completed status and the attendance window. */
export function lineupEditingOpen(match: LiveMatch, now: Date): boolean {
  if (['cancelled', 'draft', 'settled'].includes(match.status) || match.ratingsRevealedAt) return false;
  if ((match.viewer?.canEditLineup ?? match.viewer?.isHost) && match.lineup?.controllerEditingClosesAt !== undefined) {
    return match.lineup.controllerEditingClosesAt !== null && now < new Date(match.lineup.controllerEditingClosesAt);
  }
  return match.status !== 'cancelled' && match.status !== 'draft' &&
    now < lineupClosesAt(new Date(match.kickoffAt), match.durationMin, actualEnd(match));
}

export function lineupGraceNotice(match: LiveMatch & { squad: { timezone: string } }, now: Date): string | null {
  const kickoff = new Date(match.kickoffAt);
  const recordedEnd = actualEnd(match);
  const end = recordedEnd ?? matchScheduledEnd(kickoff, match.durationMin);
  if (!lineupEditingOpen(match, now) || now < end) return null;
  if ((match.viewer?.canEditLineup ?? match.viewer?.isHost) && match.lineup?.controllerEditingClosesAt) {
    return 'Controllers can correct the lineup until ratings reveal. Check-in still closes 20 minutes after full time.';
  }
  const until = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric', minute: '2-digit', timeZone: match.squad.timezone,
  }).format(lineupClosesAt(kickoff, match.durationMin, recordedEnd));
  return recordedEnd
    ? `Lineup stays open until ${until}`
    : `Running over? Lineup stays open until ${until}`;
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
