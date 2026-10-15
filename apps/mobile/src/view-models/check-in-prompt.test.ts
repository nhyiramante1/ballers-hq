import { describe, expect, it } from 'vitest';

import { checkInPrompt } from './check-in-prompt';

const KICKOFF = '2026-09-29T21:00:00.000Z';
const match = (overrides: Partial<Parameters<typeof checkInPrompt>[0]> = {}) => ({
  status: 'filling',
  kickoffAt: KICKOFF,
  durationMin: 40,
  venue: { name: 'Phi Chi Field' },
  viewer: { rsvp: 'in', hasCheckedIn: false },
  ...overrides,
});
const at = (iso: string) => new Date(iso);

describe('the check-in call (owner, first real match)', () => {
  it('asks from 30 minutes before kickoff, counting down', () => {
    expect(checkInPrompt(match(), at('2026-09-29T20:29:59.000Z'))).toBeNull();
    expect(checkInPrompt(match(), at('2026-09-29T20:30:00.000Z'))).toEqual({
      phase: 'soon',
      venueName: 'Phi Chi Field',
      title: 'Check in at Phi Chi Field',
      line: 'Kickoff in 30 min. Tap when you get to the pitch.',
    });
    expect(checkInPrompt(match(), at('2026-09-29T20:59:30.000Z'))?.line).toBe('Kickoff in 1 min. Tap when you get to the pitch.');
  });

  it('keeps the venue separate from the accessible action for two-line card titles', () => {
    expect(checkInPrompt(
      match({ venue: { name: 'Riverside Training Ground' } }),
      at('2026-09-29T20:30:00.000Z'),
    )).toMatchObject({
      venueName: 'Riverside Training Ground',
      title: 'Check in at Riverside Training Ground',
    });
  });

  it('keeps asking after kickoff, because late still counts, until the scheduled end', () => {
    expect(checkInPrompt(match({ status: 'live' }), at(KICKOFF))?.line).toBe('Kicking off now. Late still counts, so check in.');
    expect(checkInPrompt(match({ status: 'live' }), at('2026-09-29T21:12:47.000Z'))).toMatchObject({
      phase: 'started',
      line: 'Started 12 min ago. Late still counts, so check in.',
    });
    expect(checkInPrompt(match({ status: 'live' }), at('2026-09-29T21:39:59.000Z'))?.phase).toBe('started');
    expect(checkInPrompt(match({ status: 'completed' }), at('2026-09-29T21:59:00.000Z'))?.phase).toBe('ended');
    expect(checkInPrompt(match({ status: 'completed' }), at('2026-09-29T22:00:00.000Z'))).toBeNull();
    expect(checkInPrompt(match({
      status: 'completed', endedAt: '2026-09-29T21:15:00.000Z',
    }), at('2026-09-29T21:34:59.999Z'))?.phase).toBe('ended');
    expect(checkInPrompt(match({
      status: 'completed', endedAt: '2026-09-29T21:15:00.000Z',
    }), at('2026-09-29T21:35:00.000Z'))).toBeNull();
  });

  it('says full time, not ball is rolling, in the grace after the whistle', () => {
    expect(checkInPrompt(match({
      status: 'completed', endedAt: '2026-09-29T21:15:00.000Z',
    }), at('2026-09-29T21:15:00.000Z'))).toMatchObject({
      phase: 'ended',
      line: 'Played? Check in so it counts. Closes in 20 min.',
    });
  });

  it('asks whether or not the match locked — the first real match never did', () => {
    for (const status of ['filling', 'locked', 'at_risk', 'live']) {
      expect(checkInPrompt(match({ status }), at('2026-09-29T20:50:00.000Z'))).not.toBeNull();
    }
  });

  it('asks only someone who is in and has not checked in, on a match still on', () => {
    const during = at('2026-09-29T20:50:00.000Z');
    expect(checkInPrompt(match({ viewer: { rsvp: 'in', hasCheckedIn: true } }), during)).toBeNull();
    for (const rsvp of ['out', 'waitlist', 'conditional', null]) {
      expect(checkInPrompt(match({ viewer: { rsvp, hasCheckedIn: false } }), during)).toBeNull();
    }
    for (const status of ['draft', 'settled', 'cancelled']) {
      expect(checkInPrompt(match({ status }), during)).toBeNull();
    }
    expect(checkInPrompt(match({ kickoffAt: 'not a date' }), during)).toBeNull();
  });
});
