import { describe, expect, it } from 'vitest';

import {
  addCalendarDays,
  calendarGrid,
  compareCalendarDays,
  mergeCalendarDay,
  minuteOptions,
  shiftCalendarMonth,
  twelveHourTime,
  twentyFourHourTime,
} from './kickoff-picker-model';

const AFTERNOON = { year: 2026, month: 8, day: 22, hour: 16, minute: 30 };

describe('calendarGrid', () => {
  it('lays a month out on Sunday-first calendar rows without using the device timezone', () => {
    const grid = calendarGrid({ year: 2026, month: 8 });

    expect(grid).toHaveLength(42);
    expect(grid.slice(0, 7)).toEqual([null, null, null, null, null, null, 1]);
    expect(grid.filter((day) => day !== null)).toEqual(Array.from({ length: 31 }, (_, index) => index + 1));
  });

  it('handles leap years', () => {
    expect(calendarGrid({ year: 2028, month: 2 }).filter((day) => day !== null)).toHaveLength(29);
  });
});

describe('calendar selection', () => {
  it('changes only the calendar day and preserves the exact wall-clock time', () => {
    expect(mergeCalendarDay(AFTERNOON, { year: 2027, month: 1 }, 2))
      .toEqual({ year: 2027, month: 1, day: 2, hour: 16, minute: 30 });
  });

  it('navigates across year boundaries', () => {
    expect(shiftCalendarMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftCalendarMonth({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
  });
});

describe('time selection', () => {
  it('round-trips every 24-hour value through the visible 12-hour controls', () => {
    for (let hour = 0; hour < 24; hour += 1) {
      const visible = twelveHourTime(hour);
      expect(twentyFourHourTime(visible.hour, visible.period)).toBe(hour);
    }
  });

  it('handles midnight and noon', () => {
    expect(twelveHourTime(0)).toEqual({ hour: 12, period: 'AM' });
    expect(twelveHourTime(12)).toEqual({ hour: 12, period: 'PM' });
    expect(twentyFourHourTime(12, 'AM')).toBe(0);
    expect(twentyFourHourTime(12, 'PM')).toBe(12);
  });
});


describe('calendar days', () => {
  it('adds days across month and year ends', () => {
    expect(addCalendarDays({ year: 2026, month: 12, day: 30 }, 3)).toEqual({ year: 2027, month: 1, day: 2 });
    expect(addCalendarDays({ year: 2028, month: 2, day: 28 }, 1)).toEqual({ year: 2028, month: 2, day: 29 });
  });

  it('orders days', () => {
    expect(compareCalendarDays({ year: 2026, month: 9, day: 21 }, { year: 2026, month: 9, day: 22 })).toBeLessThan(0);
    expect(compareCalendarDays({ year: 2027, month: 1, day: 1 }, { year: 2026, month: 12, day: 31 })).toBeGreaterThan(0);
    expect(compareCalendarDays(AFTERNOON, AFTERNOON)).toBe(0);
  });
});

describe('minuteOptions', () => {
  it('steps in fives', () => {
    expect(minuteOptions(30)).toEqual([0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]);
  });

  it('keeps an off-step value so opening the picker never moves the kickoff', () => {
    expect(minuteOptions(32)).toContain(32);
    expect(minuteOptions(32)).toHaveLength(13);
  });
});
