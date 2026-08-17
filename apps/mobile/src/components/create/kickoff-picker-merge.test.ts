import { describe, expect, it } from 'vitest';

import { mergeAndroidDate, mergeAndroidTime } from './kickoff-picker-merge';
import { isRepresentableOnDevice, partsToDisplayCarrier, partsToUtcCalendarDate } from './kickoff-picker-props';

const AFTERNOON = { year: 2026, month: 8, day: 22, hour: 16, minute: 30 };

describe('mergeAndroidDate', () => {
  /**
   * **The blocker: Material 3 reports the selected day as UTC midnight.** Selecting 22 August
   * arrives as `2026-08-22T00:00:00Z`, whose local fields in any US zone are the 21st — so
   * reading it with `getDate()` recorded the day before, for every date, always.
   */
  it('takes the calendar day from the UTC fields, not the local ones', () => {
    const selected = new Date('2026-08-22T00:00:00.000Z');

    expect(mergeAndroidDate(selected, AFTERNOON)).toMatchObject({ year: 2026, month: 8, day: 22 });
  });

  it('keeps the time the host already chose, since this dialog answers only the day', () => {
    const merged = mergeAndroidDate(new Date('2026-09-01T00:00:00.000Z'), AFTERNOON);

    expect(merged).toEqual({ year: 2026, month: 9, day: 1, hour: 16, minute: 30 });
  });

  /**
   * A date whose UTC and local days differ in the *other* direction, so the assertion cannot
   * pass by both readings agreeing. `2026-01-01T00:00:00Z` is 31 December locally in the US.
   */
  it('does not roll the year back at a January boundary', () => {
    expect(mergeAndroidDate(new Date('2026-01-01T00:00:00.000Z'), AFTERNOON))
      .toMatchObject({ year: 2026, month: 1, day: 1 });
  });
});

describe('mergeAndroidTime', () => {
  it('takes the hour and minute from the clock face', () => {
    const picked = new Date(2026, 0, 1, 19, 45);

    expect(mergeAndroidTime(picked, AFTERNOON)).toMatchObject({ hour: 19, minute: 45 });
  });

  /**
   * The other half of the same bug: the time dialog is seeded with a date, and if the merge
   * took that date rather than the current one, confirming a time would move the match.
   */
  it('keeps the day, so confirming a time cannot move the match', () => {
    const picked = new Date(2020, 5, 5, 19, 45);

    expect(mergeAndroidTime(picked, AFTERNOON)).toMatchObject({ year: 2026, month: 8, day: 22 });
  });
});

describe('device-zone edges', () => {
  /**
   * The seed conventions differ per dialog, and mixing them was a blocker: Material reads the
   * date selection as a UTC calendar day, so a local carrier late in the evening west of UTC
   * seeded the *next* day merely by opening the dialog.
   */
  it('seeds the date dialog with the calendar day, not an offset instant', () => {
    const parts = { year: 2026, month: 8, day: 22, hour: 23, minute: 30 };

    const seed = partsToUtcCalendarDate(parts);

    expect(seed.toISOString()).toBe('2026-08-22T00:00:00.000Z');
    // And it survives the round trip the component actually performs.
    expect(mergeAndroidDate(seed, parts)).toMatchObject({ year: 2026, month: 8, day: 22 });
  });

  /**
   * A wall time the *device* cannot represent is still legitimate at the pitch. The policy is
   * to keep the date and show midday rather than let the constructor pick an hour silently.
   */
  it('keeps the chosen day when the device zone cannot show the hour', () => {
    const parts = { year: 2026, month: 3, day: 8, hour: 2, minute: 30 };

    const carrier = partsToDisplayCarrier(parts);

    // This machine is America/New_York, which skips 02:30 on that date — so the fallback runs.
    expect(isRepresentableOnDevice(parts)).toBe(false);
    expect(carrier.getDate()).toBe(8);
    expect(carrier.getHours()).toBe(12);
  });

  it('uses the exact wall time whenever the device can represent it', () => {
    const parts = { year: 2026, month: 8, day: 22, hour: 16, minute: 30 };

    expect(isRepresentableOnDevice(parts)).toBe(true);
    expect(partsToDisplayCarrier(parts).getHours()).toBe(16);
  });
});
