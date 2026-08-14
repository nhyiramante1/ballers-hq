import { describe, expect, it } from 'vitest';

import { nextZonedWeekdayAt, tzOffsetMs, zonedDateText, zonedParts, zonedWallTimeToUtc } from './index';

/**
 * The cases that matter are the DST ones. A single-pass conversion passes every test in
 * July and fails for one hour in November, which is why the boundary cases are asserted
 * explicitly rather than trusted to a round-trip.
 *
 * `America/Detroit`: EDT (UTC-4) in summer, EST (UTC-5) in winter. Transitions at 2 AM
 * local on the second Sunday in March and the first Sunday in November.
 */
describe('zonedWallTimeToUtc', () => {
  it('converts summer wall time at the eastern summer offset', () => {
    expect(zonedWallTimeToUtc({ year: 2026, month: 8, day: 15, hour: 16 }).toISOString())
      .toBe('2026-08-15T20:00:00.000Z');
  });

  it('converts winter wall time at the eastern winter offset', () => {
    expect(zonedWallTimeToUtc({ year: 2027, month: 1, day: 9, hour: 16 }).toISOString())
      .toBe('2027-01-09T21:00:00.000Z');
  });

  it('is correct on both sides of the spring transition', () => {
    // 2026-03-08: clocks go forward at 2 AM. 1 AM is EST, 3 AM is EDT.
    expect(zonedWallTimeToUtc({ year: 2026, month: 3, day: 8, hour: 1 }).toISOString())
      .toBe('2026-03-08T06:00:00.000Z');
    expect(zonedWallTimeToUtc({ year: 2026, month: 3, day: 8, hour: 3 }).toISOString())
      .toBe('2026-03-08T07:00:00.000Z');
  });

  it('is correct on both sides of the autumn transition', () => {
    // 2026-11-01: clocks go back at 2 AM. 12:30 AM is EDT, 3 AM is EST.
    expect(zonedWallTimeToUtc({ year: 2026, month: 11, day: 1, hour: 0, minute: 30 }).toISOString())
      .toBe('2026-11-01T04:30:00.000Z');
    expect(zonedWallTimeToUtc({ year: 2026, month: 11, day: 1, hour: 3 }).toISOString())
      .toBe('2026-11-01T08:00:00.000Z');
  });

  it('round-trips every hour across both transition days', () => {
    // The property that a single-pass implementation breaks: reading the result back on
    // the wall must return the wall time we asked for. Skipped only for the hour that does
    // not exist in local time, which no real kickoff can name.
    const mismatches: string[] = [];
    for (const [month, day] of [[3, 8], [11, 1]] as const) {
      for (let hour = 0; hour < 24; hour += 1) {
        if (month === 3 && day === 8 && hour === 2) continue; // does not exist locally
        const instant = zonedWallTimeToUtc({ year: 2026, month, day, hour, minute: 30 });
        const back = zonedParts(instant);
        if (back.hour !== hour || back.day !== day || back.minute !== 30) {
          mismatches.push(`${month}/${day} ${hour}:30 -> ${back.month}/${back.day} ${back.hour}:${back.minute}`);
        }
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('defaults the time components to midnight', () => {
    expect(zonedWallTimeToUtc({ year: 2026, month: 8, day: 15 }).toISOString())
      .toBe('2026-08-15T04:00:00.000Z');
  });

  it('honours a timezone other than the squad default', () => {
    expect(zonedWallTimeToUtc({ year: 2026, month: 8, day: 15, hour: 16 }, 'UTC').toISOString())
      .toBe('2026-08-15T16:00:00.000Z');
  });
});

describe('zonedParts', () => {
  it('reads an instant as it appears on the wall, not in UTC', () => {
    expect(zonedParts(new Date('2026-08-15T20:00:00.000Z'))).toEqual({
      year: 2026, month: 8, day: 15, hour: 16, minute: 0, second: 0,
    });
  });

  it('reports midnight as hour 0 rather than 24', () => {
    expect(zonedParts(new Date('2026-08-15T04:00:00.000Z')).hour).toBe(0);
  });
});

describe('tzOffsetMs', () => {
  it('is -4 hours in eastern summer and -5 in eastern winter', () => {
    expect(tzOffsetMs(new Date('2026-08-15T20:00:00.000Z'))).toBe(-4 * 60 * 60_000);
    expect(tzOffsetMs(new Date('2027-01-09T21:00:00.000Z'))).toBe(-5 * 60 * 60_000);
  });
});

describe('nextZonedWeekdayAt', () => {
  const SATURDAY = 6;

  it('finds the coming Saturday from midweek', () => {
    // 2026-08-14T12:00Z is a Friday morning in Detroit.
    expect(nextZonedWeekdayAt(SATURDAY, 16, new Date('2026-08-14T12:00:00.000Z')).toISOString())
      .toBe('2026-08-15T20:00:00.000Z');
  });

  it('counts today while the hour is still ahead, and rolls over once it is not', () => {
    // 19:59Z is 15:59 local on the Saturday — still today.
    expect(nextZonedWeekdayAt(SATURDAY, 16, new Date('2026-08-15T19:59:00.000Z')).toISOString())
      .toBe('2026-08-15T20:00:00.000Z');
    // 20:00Z is exactly 16:00 local, so the hour has arrived and the answer is next week.
    expect(nextZonedWeekdayAt(SATURDAY, 16, new Date('2026-08-15T20:00:00.000Z')).toISOString())
      .toBe('2026-08-22T20:00:00.000Z');
  });

  it('applies the winter offset in winter', () => {
    expect(nextZonedWeekdayAt(SATURDAY, 16, new Date('2027-01-08T12:00:00.000Z')).toISOString())
      .toBe('2027-01-09T21:00:00.000Z');
  });

  it('always lands on the requested weekday at the requested hour, all year', () => {
    // The arithmetic walks a UTC calendar and reapplies the zone; this is the sweep that
    // catches it drifting a day either side of a DST switch.
    const wrong: string[] = [];
    for (let i = 0; i < 400; i += 1) {
      const now = new Date(Date.UTC(2026, 0, 1, 9, 0, 0) + i * 86400000);
      const result = nextZonedWeekdayAt(SATURDAY, 16, now);
      const parts = zonedParts(result);
      const asUtcDay = new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
      if (asUtcDay !== SATURDAY || parts.hour !== 16 || parts.minute !== 0) {
        wrong.push(`${now.toISOString()} -> ${result.toISOString()} (day ${asUtcDay}, ${parts.hour}:${parts.minute})`);
      }
      if (result.getTime() <= now.getTime()) wrong.push(`not future: ${now.toISOString()}`);
    }
    expect(wrong.slice(0, 5)).toEqual([]);
  });
});

describe('zonedDateText', () => {
  it('reads the squad’s date, not the reader’s, across midnight', () => {
    // 03:00Z on the 16th is still 23:00 on the 15th in Detroit.
    expect(zonedDateText(new Date('2026-08-16T03:00:00.000Z'))).toBe('2026-08-15');
    expect(zonedDateText(new Date('2026-08-16T05:00:00.000Z'))).toBe('2026-08-16');
  });

  it('pads single-digit months and days', () => {
    expect(zonedDateText(new Date('2027-01-09T21:00:00.000Z'))).toBe('2027-01-09');
  });
});
