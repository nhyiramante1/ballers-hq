import { describe, expect, it } from 'vitest';

import {
  automaticCheckInCandidate,
  createAutomaticCheckInLedger,
  isInsideCheckInRadius,
} from './automatic-check-in';

const match = {
  id: 'match-1', status: 'locked', kickoffAt: '2026-10-14T20:00:00.000Z', durationMin: 90,
  venue: { lat: 42.929, lng: -85.587, checkinRadiusM: 120 },
  viewer: { rsvp: 'in', canCheckIn: true, hasCheckedIn: false },
};

describe('automatic check-in eligibility', () => {
  it('requires the check-in window and an in-match viewer', () => {
    expect(automaticCheckInCandidate(match, new Date('2026-10-14T19:30:00.000Z'))).toBe(true);
    expect(automaticCheckInCandidate(match, new Date('2026-10-14T19:29:59.999Z'))).toBe(false);
    expect(automaticCheckInCandidate({ ...match, status: 'completed' }, new Date('2026-10-14T21:49:00.000Z'))).toBe(true);
    expect(automaticCheckInCandidate(match, new Date('2026-10-14T21:50:00.000Z'))).toBe(false);
    const ended = { ...match, status: 'completed', endedAt: '2026-10-14T20:52:00.000Z' };
    expect(automaticCheckInCandidate(ended, new Date('2026-10-14T21:11:59.999Z'))).toBe(true);
    expect(automaticCheckInCandidate(ended, new Date('2026-10-14T21:12:00.000Z'))).toBe(false);
    expect(automaticCheckInCandidate({ ...match, viewer: { ...match.viewer, rsvp: 'out' } }, new Date('2026-10-14T20:00:00.000Z'))).toBe(false);
    expect(automaticCheckInCandidate({ ...match, viewer: { ...match.viewer, canCheckIn: false } }, new Date('2026-10-14T20:00:00.000Z'))).toBe(false);
  });

  it('allows only one attempt per match until the next app open', () => {
    const ledger = createAutomaticCheckInLedger();
    expect(ledger.claim(match.id)).toBe(true);
    expect(ledger.claim(match.id)).toBe(false);
    ledger.beginAppOpen();
    expect(ledger.claim(match.id)).toBe(true);
  });

  it('quietly rejects an outside or too-inaccurate reading', () => {
    expect(isInsideCheckInRadius({ latitude: match.venue.lat, longitude: match.venue.lng, accuracy: 8 }, match.venue)).toBe(true);
    expect(isInsideCheckInRadius({ latitude: 42.94, longitude: -85.587, accuracy: 8 }, match.venue)).toBe(false);
    expect(isInsideCheckInRadius({ latitude: match.venue.lat, longitude: match.venue.lng, accuracy: 121 }, match.venue)).toBe(false);
  });
});
