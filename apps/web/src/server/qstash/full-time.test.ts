import { describe, expect, it } from 'vitest';
import { parseFullTimeJob } from './full-time';

describe('signed full-time job payload', () => {
  it('accepts the two scheduled kinds without accepting arbitrary commands', () => {
    for (const kind of ['automatic_full_time', 'full_time_nudge']) {
      const job = { matchId: 'match', kind, scheduledFor: '2026-10-18T23:00:00.000Z' };
      expect(parseFullTimeJob(JSON.stringify(job))).toEqual(job);
    }
  });
  it.each(['{', 'null', '[]', '{}', '{"matchId":"x","kind":"end_anything","scheduledFor":"now"}',
    '{"matchId":"x","kind":"automatic_full_time","scheduledFor":"not a date"}'])('rejects invalid payload %s', body => {
    expect(() => parseFullTimeJob(body)).toThrow('Invalid full-time job');
  });
});
