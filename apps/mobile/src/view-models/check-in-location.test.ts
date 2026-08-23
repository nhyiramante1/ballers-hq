import { describe, expect, it } from 'vitest';

import { checkInInputFromLocation } from './check-in-location';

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
