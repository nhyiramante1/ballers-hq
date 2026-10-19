import { describe, expect, it } from 'vitest';

import { arrivalStatusLabel } from './match';

const saidAt = '2026-08-14T20:10:00.000Z';
const base = { onMyWayAt: saidAt, onMyWayEtaMin: 10 as const, checkedInAt: null, attendance: 'unknown' as const };

describe('arrivalStatusLabel', () => {
  it('says the answer as given while it still stands', () => {
    expect(arrivalStatusLabel(base, new Date('2026-08-14T20:15:00Z'))).toBe('On my way · 10 min');
  });

  /**
   * **The decision this function exists to hold.** A lapsed promise that disappeared would be
   * indistinguishable from never having answered, turning "told us and did not come" into "said
   * nothing" — flattering the one player it describes at the expense of the ten deciding whether
   * to start without them.
   */
  it('keeps saying it after the ETA passes, and says how long ago', () => {
    expect(arrivalStatusLabel(base, new Date('2026-08-14T20:32:00Z')))
      .toBe('Said 10 min, 22 min ago');
  });

  it('stops counting minutes past an hour', () => {
    expect(arrivalStatusLabel(base, new Date('2026-08-14T21:40:00Z')))
      .toBe('Said 10 min, over an hour ago');
  });

  it('says nothing once they are here', () => {
    // A stale ETA under the name of somebody standing on the pitch is noise; arrival is the
    // whole story from then on.
    expect(arrivalStatusLabel(
      { ...base, checkedInAt: '2026-08-14T20:18:00.000Z', attendance: 'present' },
      new Date('2026-08-14T20:32:00Z'),
    )).toBeNull();
  });

  it('says nothing when a vouch recorded them without a timestamp', () => {
    expect(arrivalStatusLabel(
      { ...base, attendance: 'present' },
      new Date('2026-08-14T20:32:00Z'),
    )).toBeNull();
  });

  it('says nothing when they never answered', () => {
    expect(arrivalStatusLabel(
      { onMyWayAt: null, onMyWayEtaMin: null, checkedInAt: null, attendance: 'unknown' },
      new Date('2026-08-14T20:32:00Z'),
    )).toBeNull();
  });
});
