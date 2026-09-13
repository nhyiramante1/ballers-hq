import { describe, expect, it } from 'vitest';

import { matchTitle, venueNeedsSaying } from './match-title';

const venue = { name: 'Phi Chi Field' };
const squad = { name: 'Riverside FC' };

describe('matchTitle', () => {
  it('names an in-squad match by its venue', () => {
    expect(matchTitle({ squad, venue, awaySquad: null })).toBe('Phi Chi Field');
    expect(matchTitle({ squad, venue })).toBe('Phi Chi Field');
  });

  it('names a challenge by both squads, home first', () => {
    expect(matchTitle({ squad, venue, awaySquad: { name: 'Eastside United' } }))
      .toBe('Riverside FC vs Eastside United');
  });

  /** The venue is still true; it just is not the title any more, so somebody has to show it. */
  it('says when the venue has been displaced', () => {
    expect(venueNeedsSaying({ squad, venue, awaySquad: null })).toBe(false);
    expect(venueNeedsSaying({ squad, venue, awaySquad: { name: 'Eastside United' } })).toBe(true);
  });
});
