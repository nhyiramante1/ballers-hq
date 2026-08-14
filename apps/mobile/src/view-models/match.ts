import { LOCALE, TIMEZONE } from '@campus-ball/shared/config';
import type { MatchDetail, MatchPlayer, MatchRole, MatchSummary } from '@campus-ball/shared/contract';
import { dropOutCountsAsNoShow, dropOutCutoff } from '@campus-ball/shared/reminders';

/**
 * Offset of `timeZone` from UTC at a given instant, in milliseconds.
 *
 * Intl is the only thing in the platform that knows the DST rules, so we ask it what
 * the instant looks like on the wall in that zone, read that back as if it were UTC,
 * and the difference is the offset.
 */
function tzOffsetMs(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  // Some engines render midnight as hour 24; normalise before reconstructing.
  const asUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour') % 24,
    get('minute'),
    get('second'),
  );
  return asUtc - instant.getTime();
}

/**
 * Turns wall-clock time in the squad's timezone into a real UTC instant.
 *
 * The previous version treated "4:30 PM" as 16:30Z, which was only ever correct
 * because Accra is UTC+0. On Eastern time that stored every match four or five hours
 * wrong — and a football app that lies about kickoff is worse than no app.
 *
 * Two passes: the first offset is looked up at the wrong instant (we don't know the
 * real one yet), so the second pass re-reads it at the corrected instant. That is what
 * makes the hour either side of a DST switch come out right.
 */
function zonedWallTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
): Date {
  const wallAsUtc = Date.UTC(year, month - 1, day, hour, minute);
  const firstPass = wallAsUtc - tzOffsetMs(new Date(wallAsUtc), TIMEZONE);
  const secondPass = wallAsUtc - tzOffsetMs(new Date(firstPass), TIMEZONE);
  return new Date(secondPass);
}

const statusPriority: Record<MatchSummary['status'], number> = {
  live: 0,
  at_risk: 1,
  locked: 2,
  filling: 3,
  draft: 4,
  completed: 5,
  settled: 6,
  cancelled: 7,
};

export function orderMatches<T extends MatchSummary>(matches: T[]): T[] {
  return [...matches].sort((a, b) =>
    statusPriority[a.status] - statusPriority[b.status] ||
    new Date(a.kickoffAt).getTime() - new Date(b.kickoffAt).getTime(),
  );
}

export function countdownLabel(kickoffAt: string, now = new Date()): string {
  const minutes = Math.round((new Date(kickoffAt).getTime() - now.getTime()) / 60_000);
  if (minutes <= 0) return 'Kickoff time reached';
  if (minutes < 60) return `Starts in ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return remaining === 0 ? `Starts in ${hours}h` : `Starts in ${hours}h ${remaining}m`;
}

export function statusLabel(status: MatchSummary['status']): string {
  return ({ draft: 'DRAFT', filling: 'FILLING', locked: 'MATCH IS ON', at_risk: 'AT RISK', live: 'LIVE', completed: 'COMPLETED', settled: 'SETTLED', cancelled: 'CANCELLED' })[status];
}

export function rsvpCopy(value: MatchDetail['viewer']['rsvp']): string {
  return value === 'conditional' ? 'In if it locks' : value === 'in' ? "You're in" : value === 'out' ? "You're out" : value === 'waitlist' ? 'Waitlisted' : 'No RSVP yet';
}

/** The wall-clock time, in the squad's zone, after which a drop-out is recorded. */
export function dropOutDeadlineLabel(kickoffAt: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: TIMEZONE,
  }).format(dropOutCutoff(new Date(kickoffAt)));
}

export type DropOutNotice = { tone: 'secondary' | 'warning'; text: string };

/**
 * What tapping "I'm out" will actually cost, in words.
 *
 * CB-6 enforces the T-2h rule server-side and every screen was silent about it, which
 * makes the show-rate percentage a number you can damage without ever being told the
 * rule. Three states rather than two:
 *
 * - **Not locked.** `attendance.ts` returns early on `lockedAt === null`, and only members
 *   of the lock snapshot are ever marked, so a player who drops while the ball is filling
 *   cannot be recorded at all. Naming a deadline here would invent a consequence.
 * - **Locked, before the cutoff.** The deadline is real and worth planning around.
 * - **Locked, after it.** The copy *changes* rather than disappearing — a deadline that
 *   vanishes once it bites is how someone taps "I'm out" believing it is still free.
 *
 * Never phrased as a warning against dropping out. The honest signal frees a waitlist
 * spot and beats the silence that reads the same as a no-show.
 *
 * Silent for any viewer who cannot be marked in the first place. Adjudication walks the
 * lock snapshot, which is `players.filter(countsAsConfirmed)` captured at lock, so a
 * waitlisted viewer — or one who has not RSVP'd — is never a candidate, and telling them
 * a drop would cost a no-show states a consequence the server will not apply. Also silent
 * once the viewer is already `out`: they have no drop left to make, and past the cutoff
 * the copy would read as a verdict on the drop they *did* make, which may well have been
 * in time. Confirming that they made it is a fair thing to show, but it is different copy
 * and belongs in its own change rather than smuggled in here.
 *
 * `viewer.rsvp` is a **proxy** for snapshot membership, not the real predicate — the
 * snapshot is not on `MatchDetail` and the client cannot see it. It is still wrong for
 * someone who confirmed *after* lock, who is also never marked. That residual is much
 * smaller than showing the line to everyone; do not add a contract field to close it
 * without asking first.
 */
export function dropOutNotice(
  match: Pick<MatchDetail, 'status' | 'lockedAt' | 'kickoffAt' | 'viewer'>,
  now = new Date(),
): DropOutNotice | null {
  // Adjudication has already run or will never run; there is no consequence to describe.
  if (match.status === 'cancelled' || match.status === 'completed' || match.status === 'settled') {
    return null;
  }
  if (match.viewer.rsvp !== 'in' && match.viewer.rsvp !== 'conditional') return null;
  if (match.lockedAt === null) {
    return { tone: 'secondary', text: 'Nothing counts until this ball locks — drop out now and it leaves no mark.' };
  }
  if (dropOutCountsAsNoShow(new Date(match.kickoffAt), now)) {
    return { tone: 'warning', text: 'Dropping out now counts as a no-show. Still worth doing — it frees your spot for the waitlist.' };
  }
  return {
    tone: 'secondary',
    text: `Free to drop out until ${dropOutDeadlineLabel(match.kickoffAt)}. After that it counts as a no-show.`,
  };
}

/**
 * Who the host can hand the ball to.
 *
 * Mirrors the server's `countsAsConfirmed` — verified, and `in` or `conditional` — but is
 * a separate declaration because that predicate lives in `apps/web/src/server/match/state.ts`
 * over `PlayerFacts` and is not importable from mobile. The server re-derives the nominee
 * at write time and falls back to its own automatic choice if this list is stale, so a
 * disagreement yields a different-but-valid successor rather than a bad transfer.
 *
 * Keyed by `userId` rather than the roster-row `id`: the transfer endpoint matches a
 * nominee on `userId`, and for the same player those are two different values.
 */
export function hostHandoffCandidates(
  match: Pick<MatchDetail, 'players'>,
  viewerId: string | null,
): Array<{ userId: string; displayName: string }> {
  return match.players.flatMap((player) =>
    player.userId !== null &&
    player.userId !== viewerId &&
    player.isVerified &&
    (player.rsvp === 'in' || player.rsvp === 'conditional')
      ? [{ userId: player.userId, displayName: player.displayName }]
      : []);
}

export function separateRoster(players: MatchPlayer[]) {
  return {
    verified: players.filter((player) => player.isVerified),
    pendingGuests: players.filter((player) => !player.isVerified),
  };
}

export function requiredRoleBlocker(match: Pick<MatchDetail, 'roles'>): string | null {
  const missing = match.roles.filter((role) => role.isRequired && role.claimedBy === null).map((role) => role.kind);
  return missing.length === 0 ? null : `${missing.join(', ')} required before lock`;
}

export function viewerOwnsRole(role: MatchRole, viewerId: string | null): boolean {
  return viewerId !== null && role.claimedBy?.id === viewerId;
}

export function kickoffIso(dateText: string, timeText: string): string | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateText.trim());
  const timeMatch = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(timeText.trim());
  if (!dateMatch || !timeMatch) return null;

  const [, yearText, monthText, dayText] = dateMatch;
  const [, hourText, minuteText, meridiemText] = timeMatch;
  if (!yearText || !monthText || !dayText || !hourText || !minuteText || !meridiemText) return null;

  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour12 = Number(hourText);
  const minute = Number(minuteText);
  if (hour12 < 1 || hour12 > 12 || minute < 0 || minute > 59) return null;

  const hour = hour12 % 12 + (meridiemText.toUpperCase() === 'PM' ? 12 : 0);

  // Validate the calendar date against a UTC construction first — Feb 30 must be
  // rejected before we start converting zones.
  const probe = new Date(Date.UTC(year, month - 1, day, hour, minute));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) return null;

  const value = zonedWallTimeToUtc(year, month, day, hour, minute);

  return value.toISOString();
}
