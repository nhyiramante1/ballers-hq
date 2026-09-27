import type { MatchSummary } from '@campus-ball/shared/contract';
import { describe, expect, it } from 'vitest';

import { homeHighlight } from './home-highlight';

const experienced = { matchesPlayed: 14, showRate: 0.93, rating: 74 };
const newcomer = { matchesPlayed: 1, showRate: null, rating: null };
const played = (kickoffAt: string) => ({ id: kickoffAt, kickoffAt, status: 'settled' } as unknown as MatchSummary);
// Day 20,000 since the epoch is even (a "last match" day); 20,001 is odd (a "record" day).
const evenDay = new Date(20_000 * 86_400_000 + 12 * 3_600_000);
const oddDay = new Date(20_001 * 86_400_000 + 12 * 3_600_000);

/** Owner, 2026-09-27: Home "just looks empty for an experienced player" with nothing coming up. */
describe('what fills Home for an experienced player', () => {
  it('leaves a newer player with the how-it-works drawing', () => {
    expect(homeHighlight(newcomer, [], false, evenDay)).toBeNull();
    expect(homeHighlight(null, [], false, evenDay)).toBeNull();
  });

  it('shows the most recent played match on alternate days', () => {
    const older = played('2024-01-01T18:00:00.000Z');
    const latest = played('2024-06-01T18:00:00.000Z');
    expect(homeHighlight(experienced, [older, latest], false, evenDay)).toEqual({ kind: 'last-match', match: latest });
  });

  it('shows the record on the other days', () => {
    const highlight = homeHighlight(experienced, [played('2024-06-01T18:00:00.000Z')], false, oddDay);
    expect(highlight).toEqual({
      kind: 'record',
      stats: [
        { label: 'Matches', value: '14' },
        { label: 'Show rate', value: expect.any(String) },
        { label: 'Rating', value: '74' },
      ],
    });
  });

  it('shows the record when there is no played match, or when Recent already lists it', () => {
    expect(homeHighlight(experienced, [], false, evenDay)?.kind).toBe('record');
    expect(homeHighlight(experienced, [played('2024-06-01T18:00:00.000Z')], true, evenDay)?.kind).toBe('record');
  });

  it('leaves a hidden rating out rather than showing a blank', () => {
    const highlight = homeHighlight({ ...experienced, rating: null }, [], false, oddDay);
    expect(highlight?.kind === 'record' && highlight.stats.map((stat) => stat.label)).toEqual(['Matches', 'Show rate']);
  });
});
