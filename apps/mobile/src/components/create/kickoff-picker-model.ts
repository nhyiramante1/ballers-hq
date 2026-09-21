import type { KickoffParts } from '@/view-models/match';

export type CalendarMonth = Pick<KickoffParts, 'year' | 'month'>;
export type Period = 'AM' | 'PM';

/** A stable six-week grid keeps the modal from changing height between months. */
export function calendarGrid({ year, month }: CalendarMonth): (number | null)[] {
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const dayCount = new Date(Date.UTC(year, month, 0)).getUTCDate();

  return Array.from({ length: 42 }, (_, index) => {
    const day = index - firstWeekday + 1;
    return day >= 1 && day <= dayCount ? day : null;
  });
}

/** Month navigation that crosses year boundaries without constructing a device-local date. */
export function shiftCalendarMonth(current: CalendarMonth, delta: -1 | 1): CalendarMonth {
  const zeroBased = current.month - 1 + delta;
  if (zeroBased < 0) return { year: current.year - 1, month: 12 };
  if (zeroBased > 11) return { year: current.year + 1, month: 1 };
  return { year: current.year, month: zeroBased + 1 };
}

export function mergeCalendarDay(
  current: KickoffParts,
  calendar: CalendarMonth,
  day: number,
): KickoffParts {
  return { ...current, ...calendar, day };
}

export function twelveHourTime(hour: number): { hour: number; period: Period } {
  return { hour: hour % 12 || 12, period: hour >= 12 ? 'PM' : 'AM' };
}

export function twentyFourHourTime(hour: number, period: Period): number {
  return (hour % 12) + (period === 'PM' ? 12 : 0);
}


export type CalendarDay = Pick<KickoffParts, 'year' | 'month' | 'day'>;

/** Pure calendar arithmetic: `Date.UTC` rolls month and year, and no zone offset is applied. */
export function addCalendarDays(from: CalendarDay, days: number): CalendarDay {
  const next = new Date(Date.UTC(from.year, from.month - 1, from.day + days));
  return { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate() };
}

/** Negative when `a` is the earlier day, zero on the same day. */
export function compareCalendarDays(a: CalendarDay, b: CalendarDay): number {
  return (a.year - b.year) || (a.month - b.month) || (a.day - b.day);
}

/**
 * The minute wheel moves in fives — kickoffs are "7:30", not "7:32". A value already off the
 * step (an edited match, a default someone changes later) keeps its own row, so opening the
 * picker never quietly moves a kickoff.
 */
export function minuteOptions(current: number, step = 5): number[] {
  const options = Array.from({ length: 60 / step }, (_, index) => index * step);
  if (!options.includes(current)) options.push(current);
  return options.sort((a, b) => a - b);
}
