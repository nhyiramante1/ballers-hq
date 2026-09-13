import { describe, expect, it, vi } from 'vitest';

/**
 * `example-match` renders a `MatchCard`, which now carries squad crests and so reaches
 * `expo-image`. That module reads `__DEV__` at load and vitest does not define it — the CN-15
 * wall. Only the fixture's date is under test here; the artwork is irrelevant to it.
 */
vi.mock('expo-image', () => ({ Image: 'img' }));

import { exampleMatch } from './example-match';

/**
 * The example is fixture data, so most of it cannot be wrong. The one thing that can rot is
 * the date — which is exactly what this component exists to avoid, and exactly what a
 * hardcoded literal would have got wrong silently a week after shipping.
 */
describe('exampleMatch', () => {
  it('is always in the future, whenever it is read', () => {
    const stale: string[] = [];
    for (let i = 0; i < 400; i += 1) {
      const now = new Date(Date.UTC(2026, 0, 1, 9, 0, 0) + i * 86400000);
      const kickoff = new Date(exampleMatch(now).kickoffAt);
      if (kickoff.getTime() <= now.getTime()) stale.push(now.toISOString());
    }
    expect(stale.slice(0, 5)).toEqual([]);
  });

  it('is never more than a week out, so it reads as the coming weekend', () => {
    const now = new Date('2026-08-16T12:00:00.000Z');
    const kickoff = new Date(exampleMatch(now).kickoffAt);
    expect(kickoff.getTime() - now.getTime()).toBeLessThanOrEqual(7 * 86400000);
  });

  it('shows a match that could actually lock', () => {
    const match = exampleMatch(new Date('2026-08-14T12:00:00.000Z'));
    // A `locked` pill above an unclaimed required role would be showing a state the rules
    // forbid — the example has to obey the product it is demonstrating.
    expect(match.status).toBe('locked');
    expect(match.roles.filter((role) => role.isRequired && role.claimedBy === null)).toEqual([]);
    expect(match.counts.confirmed).toBeGreaterThanOrEqual(match.minPlayers);
  });

  it('keeps guests pending out of the confirmed figure', () => {
    const { counts } = exampleMatch();
    // Same rule the real surfaces obey: 10 and 2 must never be presented as 12.
    expect(counts.confirmed).toBe(10);
    expect(counts.guestsPending).toBe(2);
    expect(counts.expectedTurnout).not.toBeNull();
    expect(counts.expectedTurnout!).toBeLessThan(counts.confirmed);
  });
});
