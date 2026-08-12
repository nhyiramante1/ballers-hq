import type { MatchDetail, MatchPlayer, MatchSummary } from '@campus-ball/shared/contract';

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
  const value = new Date(Date.UTC(year, month - 1, day, hour, minute));
  if (
    value.getUTCFullYear() !== year ||
    value.getUTCMonth() !== month - 1 ||
    value.getUTCDate() !== day
  ) return null;

  return value.toISOString();
}
