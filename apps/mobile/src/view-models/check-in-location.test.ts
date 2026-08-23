import { describe, expect, it } from 'vitest';

import { checkInInputFromLocation, checkInVerificationNotice } from './check-in-location';

describe('device-location check-in input', () => {
  it('sends the measured coordinate and accuracy to the server', () => {
    expect(checkInInputFromLocation({ latitude: 42.9634, longitude: -85.6681, accuracy: 8 }, 120)).toEqual({
      ok: true,
      input: { lat: 42.9634, lng: -85.6681, accuracyM: 8 },
    });
  });

  it('refuses malformed device coordinates', () => {
    expect(checkInInputFromLocation({ latitude: 91, longitude: -85.6681, accuracy: 8 }, 120)).toEqual({
      ok: false,
      reason: 'unavailable',
    });
  });

  it('does not claim a 120 metre fence was verified by a broader measurement', () => {
    expect(checkInInputFromLocation({ latitude: 42.9634, longitude: -85.6681, accuracy: 180 }, 120)).toEqual({
      ok: false,
      reason: 'not_precise_enough',
    });
    expect(checkInInputFromLocation({ latitude: 42.9634, longitude: -85.6681, accuracy: null }, 120)).toEqual({
      ok: false,
      reason: 'not_precise_enough',
    });
  });
});

describe('checkInVerificationNotice', () => {
  /**
   * The defect was not a wrong string, it was no string at all: the server marked the row and
   * every surface stayed silent, so a bypassed check-in read as a verified one.
   */
  it('says so when the geofence did not run', () => {
    expect(checkInVerificationNotice(true)).toContain('without a location check');
  });

  it('stays silent when verification actually ran', () => {
    expect(checkInVerificationNotice(false)).toBeNull();
  });

  it('stays silent when the server did not say, rather than guessing', () => {
    // The field is optional and present only on a check-in response. Absent is not the same as
    // false, but claiming an unverified check-in on a missing field would be its own lie.
    expect(checkInVerificationNotice(undefined)).toBeNull();
  });
});
