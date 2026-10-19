import { describe, expect, it } from 'vitest';
import { newPlayersToRate } from './new-players';

describe('new players since this viewer last rated', () => {
  const candidate = { userId: 'peer', eligible: true, addedAt: 10, presentAt: 20 };
  const count = (over: Partial<typeof candidate> = {}, lastSubmittedAt: number | null = 30, ratedUserIds = new Set<string>()) =>
    newPlayersToRate({ lastSubmittedAt, ratedUserIds, candidates: [{ ...candidate, ...over }] });
  it('does not nag about a present player deliberately skipped, including equality at the boundary', () => {
    expect(count()).toBe(0);
    expect(count({ presentAt: 30 })).toBe(0);
  });
  it('counts a newly added or newly vouched-present player after submission', () => {
    expect(count({ addedAt: 31 })).toBe(1);
    expect(count({ presentAt: 31 })).toBe(1);
  });
  it('requires a previous submission and a currently available unrated candidate', () => {
    expect(count({ addedAt: 40 }, null)).toBe(0);
    expect(count({ addedAt: 40, eligible: false })).toBe(0);
    expect(count({ addedAt: 40 }, 30, new Set(['peer']))).toBe(0);
    expect(count({ addedAt: 40 }, 50)).toBe(0);
  });
  it('counts people rather than duplicate roster records', () => {
    expect(newPlayersToRate({ lastSubmittedAt: 0, ratedUserIds: new Set(), candidates: [candidate, candidate] })).toBe(1);
  });
});
