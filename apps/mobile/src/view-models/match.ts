import { TIMEZONE } from '@campus-ball/shared/config';
import type { MatchDetail, MatchPlayer, MatchRole, MatchSummary } from '@campus-ball/shared/contract';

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
