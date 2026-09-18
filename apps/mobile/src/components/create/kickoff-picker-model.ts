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

