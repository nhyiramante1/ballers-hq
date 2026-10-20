import { zonedParts, zonedWallTimeToUtc } from "./time";
import { countsAsConfirmed, playerHasArrived, type ConfirmablePlayer } from './match-rules';
/** Durable arrival semantics shared by server, mock and both clients. */
export type ArrivalPlan = { firstCommittedAt?: Date | string | null; arrangedArrivalAt?: Date | string | null; addedAfterFullTimeAt?: Date | string | null };
const ms = (value: Date | string) => new Date(value).getTime();
export function arrivalCommitment(plan: ArrivalPlan, kickoff: Date | string): 'before_kickoff' | 'walk_in' | 'unknown' {
  if (plan.firstCommittedAt == null) return 'unknown';
  return ms(plan.firstCommittedAt) < ms(kickoff) ? 'before_kickoff' : 'walk_in';
}
export function validArrangedArrival(kickoff: Date, now: Date, eta: Date): boolean {
  return Number.isFinite(eta.getTime()) && now.getTime() <= kickoff.getTime() - 30 * 60_000
    && eta > kickoff && eta.getTime() <= kickoff.getTime() + 180 * 60_000;
}
export function arrivalAttendance(plan: ArrivalPlan, kickoff: Date, arrived: Date): 'present' | 'late' {
  if (plan.addedAfterFullTimeAt || arrivalCommitment(plan, kickoff) === 'walk_in') return 'present';
  const baseline = plan.arrangedArrivalAt ? ms(plan.arrangedArrivalAt) + 10 * 60_000 : kickoff.getTime();
  return arrived.getTime() >= baseline + 60_000 ? 'late' : 'present';
}
export function comingLater(player: { rsvp: string; isVerified: boolean; arrangedArrivalAt?: unknown; checkedInAt?: unknown }): boolean {
  return player.isVerified && player.rsvp === 'in' && player.arrangedArrivalAt != null && player.checkedInAt == null;
}
/** Controllers can place arranged arrivals, without counting them toward turnout or lock.
 * Generation still uses countsAsConfirmed: a coming-later player starts on the bench. */
export function lineupEligible(player: ConfirmablePlayer): boolean {
  return countsAsConfirmed(player) || comingLater(player);
}
export function arrivalLabel(plan: ArrivalPlan & { checkedInAt?: unknown; attendance?: string; commitment?: string }, kickoff?: string): string | null {
  if (plan.addedAfterFullTimeAt) return 'Added after full time';
  // A late RSVP is a commitment, not proof that the player reached the pitch. An explicit
  // no-show wins even over a stale check-in; before arrival, do not claim a walk-in happened.
  const played = plan.attendance !== 'no_show' && playerHasArrived({ checkedInAt: plan.checkedInAt,
    attendance: plan.attendance === 'present' || plan.attendance === 'late' ? plan.attendance : 'unknown' });
  if (played && (plan.commitment === 'walk_in' || (kickoff && arrivalCommitment(plan, kickoff) === 'walk_in'))) return 'Joined on the day';
  if (played && plan.arrangedArrivalAt && plan.checkedInAt) return 'Came late by arrangement';
  return null;
}

/** Clock input belongs to the squad timezone, including a game crossing midnight. */
export function arrangedArrivalFromClock(kickoffAt: string, clock: string, timeZone: string): string | null {
  const clockMatch = /^(\d{1,2}):(\d{2})$/.exec(clock.trim());
  if (!clockMatch || Number(clockMatch[1]) > 23 || Number(clockMatch[2]) > 59) return null;
  const kickoff = new Date(kickoffAt), parts = zonedParts(kickoff, timeZone);
  let eta = zonedWallTimeToUtc({ ...parts, hour: Number(clockMatch[1]), minute: Number(clockMatch[2]), second: 0 }, timeZone);
  if (eta <= kickoff) {
    const nextDay = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1));
    eta = zonedWallTimeToUtc({ year: nextDay.getUTCFullYear(), month: nextDay.getUTCMonth()+1, day: nextDay.getUTCDate(), hour: Number(clockMatch[1]), minute: Number(clockMatch[2]) }, timeZone);
  }
  return eta.getTime() > kickoff.getTime() && eta.getTime() <= kickoff.getTime()+180*60_000 ? eta.toISOString() : null;
}
