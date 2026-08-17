import { describe, expect, it } from 'vitest';

import { mergeAndroidDate, mergeAndroidTime } from './kickoff-picker-merge';
import { carrierMatchesParts, partsToUtcCalendarDate } from './kickoff-picker-props';
import { kickoffDateLabel, kickoffTimeLabel } from './kickoff-picker-labels';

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
   * **Zone-independent, which the previous version was not.** It asserted that New York skips
   * `2026-03-08 02:30` and said so in a comment, so running the file under `TZ=UTC` failed the
   * *test* rather than the code. Codex New's second blocker. The comparison is pure now, so
   * both outcomes are constructed rather than depending on the runner's OS.
   */
  it('reports a carrier that lost the wall time as not matching', () => {
    const parts = { year: 2026, month: 3, day: 29, hour: 2, minute: 30 };
    // What a zone that skips 02:30 hands back: the same instant expressed as 03:30.
    const normalised = new Date(2026, 2, 29, 3, 30, 0, 0);

    expect(carrierMatchesParts(normalised, parts)).toBe(false);
  });

  it('reports an exact carrier as matching, in any zone', () => {
    const parts = { year: 2026, month: 8, day: 22, hour: 16, minute: 30 };
    const exact = new Date(2026, 7, 22, 16, 30, 0, 0);

    expect(carrierMatchesParts(exact, parts)).toBe(true);
  });

  it('notices a carrier that kept the clock but moved the day', () => {
    const parts = { year: 2026, month: 8, day: 22, hour: 16, minute: 30 };

    expect(carrierMatchesParts(new Date(2026, 7, 23, 16, 30, 0, 0), parts)).toBe(false);
  });
});

describe('labels', () => {
  /**
   * **Nothing imported these until now**, which Codex New raised alongside the blockers:
   * removing both label functions left the suite green. They are what the host reads, and on
   * Android they are the *only* thing shown, so an unasserted label is an unasserted screen.
   */
  it('prints the parts, not a device-zone reinterpretation', () => {
    const parts = { year: 2026, month: 8, day: 22, hour: 16, minute: 30 };

    expect(kickoffTimeLabel(parts)).toBe('4:30 PM');
    expect(kickoffDateLabel(parts)).toContain('Aug');
    expect(kickoffDateLabel(parts)).toContain('22');
  });

  /** Midnight and noon are where a 12-hour formatter usually goes wrong. */
  it('handles midnight and noon', () => {
    expect(kickoffTimeLabel({ year: 2026, month: 8, day: 22, hour: 0, minute: 5 })).toBe('12:05 AM');
    expect(kickoffTimeLabel({ year: 2026, month: 8, day: 22, hour: 12, minute: 0 })).toBe('12:00 PM');
  });
});
