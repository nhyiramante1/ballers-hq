import { describe, expect, it } from 'vitest';

import { benchPlayers } from './bench';

type Player = Parameters<typeof benchPlayers>[0][number];
const player = (id: string, over: Partial<Player> = {}): Player => ({
  id, displayName: id, rsvp: 'in', isVerified: true, lineupSlot: null, team: null,
  ...over,
} as Player);

const placed = { position: 'mid', ordinal: 1 } as Player['lineupSlot'];

describe('benchPlayers', () => {
  it('is everyone confirmed without a slot, once a lineup exists', () => {
    const bench = benchPlayers([player('a', { lineupSlot: placed }), player('b'), player('c')]);
    expect(bench.map((entry) => entry.id)).toEqual(['b', 'c']);
  });

  it('is empty before anybody has been placed, rather than calling the squad a bench', () => {
    expect(benchPlayers([player('a'), player('b')])).toEqual([]);
  });

  it('leaves out players who are not confirmed', () => {
    const bench = benchPlayers([
      player('a', { lineupSlot: placed }),
      player('b', { rsvp: 'out' }),
      player('c', { rsvp: 'in', isVerified: false }),
      player('d'),
    ]);
    expect(bench.map((entry) => entry.id)).toEqual(['d']);
  });
});


it('includes coming-later players before a lineup and removes them from the bench when placed', () => {
  const later = player('later', { arrangedArrivalAt: '2026-10-20T20:20:00Z' });
  expect(benchPlayers([player('regular'), later])).toEqual([later]);
  expect(benchPlayers([player('regular', { lineupSlot: placed }), later])).toEqual([later]);
  expect(benchPlayers([{ ...later, lineupSlot: placed }])).toEqual([]);
});
