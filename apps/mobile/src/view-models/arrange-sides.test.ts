import { describe, expect, it } from 'vitest';

import { offerableSquads } from './arrange-sides';

const rows = [{ id: 'riverside' }, { id: 'knollcrest' }, { id: 'beta' }];

describe('which squads an organiser may be offered', () => {
  it('offers every squad when the organiser belongs to none of them', () => {
    expect(offerableSquads(rows, { excludeId: null, ownSquadIds: [] })).toEqual({
      rows,
      withheldOwn: false,
    });
  });

  it('keeps the other side out without calling it a rule violation', () => {
    expect(offerableSquads(rows, { excludeId: 'knollcrest', ownSquadIds: [] })).toEqual({
      rows: [{ id: 'riverside' }, { id: 'beta' }],
      withheldOwn: false,
    });
  });

  /**
   * The server refuses this outright, so the screen must not offer it. `withheldOwn` is what lets
   * the screen explain the absence instead of looking broken.
   */
  it('withholds a squad the organiser belongs to, and says it did', () => {
    expect(offerableSquads(rows, { excludeId: null, ownSquadIds: ['riverside'] })).toEqual({
      rows: [{ id: 'knollcrest' }, { id: 'beta' }],
      withheldOwn: true,
    });
  });

  it('does not blame membership when the only removal was the other side', () => {
    expect(offerableSquads(rows, { excludeId: 'beta', ownSquadIds: ['nobody'] })).toEqual({
      rows: [{ id: 'riverside' }, { id: 'knollcrest' }],
      withheldOwn: false,
    });
  });

  it('can withhold everything, which is a real state for a one-squad campus', () => {
    expect(offerableSquads(rows, { excludeId: 'beta', ownSquadIds: ['riverside', 'knollcrest'] })).toEqual({
      rows: [],
      withheldOwn: true,
    });
  });
});
