import type { PlayerSummary } from '@campus-ball/shared/contract';
import { describe, expect, it } from 'vitest';

import { showsReliabilityBadge } from './reliability-badge';

const ALL_TIERS: PlayerSummary['badge'][] = ['new', 'always', 'usually', 'flaky'];

describe('showsReliabilityBadge', () => {
  it('marks the top tier', () => {
    expect(showsReliabilityBadge('always')).toBe(true);
  });

  // The regression this exists for. `flaky` rendered as "Flaky" in amber on the match
  // detail roster, beside a named teammate, on the roster of a match they were all about
  // to play — while the squad screen and public page had already been made positive-only.
  // The rule lived at each call site, so one screen kept the label.
  it.each(['new', 'usually', 'flaky'] satisfies PlayerSummary['badge'][])(
    'renders no mark for %s',
    (badge) => {
      expect(showsReliabilityBadge(badge)).toBe(false);
    },
  );

  // Swept rather than enumerated, so a tier added to the contract later cannot quietly
  // default to being labelled.
  it('marks exactly one tier out of every tier the contract defines', () => {
    expect(ALL_TIERS.filter(showsReliabilityBadge)).toEqual(['always']);
  });
});
