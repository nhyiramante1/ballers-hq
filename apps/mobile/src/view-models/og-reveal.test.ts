import { describe, expect, it } from 'vitest';

import { ogRevealedAt, shouldShowOgRevealPopup } from './og-reveal';

describe('ogRevealedAt', () => {
  it('reads the server timestamp through', () => {
    expect(
      ogRevealedAt({ id: 'p1', ogBadgeRevealedAt: '2026-08-24T00:00:00.000Z' }),
    ).toBe('2026-08-24T00:00:00.000Z');
  });

  /**
   * **The case that decides the rollout, same shape as `showsFoundingBadge`'s.** Every profile
   * in the app is missing this field until the contract amendment ships. Absent must mean
   * "not revealed", never "unknown, so pop the celebration".
   */
  it('treats an absent, null or missing field as not revealed', () => {
    expect(ogRevealedAt({ id: 'p1' })).toBeNull();
    expect(ogRevealedAt({ id: 'p1', ogBadgeRevealedAt: null })).toBeNull();
    expect(ogRevealedAt(null)).toBeNull();
    expect(ogRevealedAt(undefined)).toBeNull();
  });
});

describe('shouldShowOgRevealPopup', () => {
  it('fires the first time a revealed instant has never been shown on this device', () => {
    expect(
      shouldShowOgRevealPopup(
        { id: 'p1', ogBadgeRevealedAt: '2026-08-24T00:00:00.000Z' },
        null,
      ),
    ).toBe(true);
  });

  it('does not fire again once this device has already shown that exact instant', () => {
    expect(
      shouldShowOgRevealPopup(
        { id: 'p1', ogBadgeRevealedAt: '2026-08-24T00:00:00.000Z' },
        '2026-08-24T00:00:00.000Z',
      ),
    ).toBe(false);
  });

  /**
   * The instant is the identity, not a boolean. A device that saw an older reveal (or one
   * that mismatches for any other reason) must still fire — this is what keeps the check
   * honest rather than degrading to "has this device ever shown any popup".
   */
  it('fires again if the stored instant does not match the server one', () => {
    expect(
      shouldShowOgRevealPopup(
        { id: 'p1', ogBadgeRevealedAt: '2026-08-24T00:00:00.000Z' },
        '2020-01-01T00:00:00.000Z',
      ),
    ).toBe(true);
  });

  it('never fires while the field is absent — inert until the contract amendment lands', () => {
    expect(shouldShowOgRevealPopup({ id: 'p1' }, null)).toBe(false);
    expect(shouldShowOgRevealPopup({ id: 'p1', isFoundingMember: true }, null)).toBe(false);
  });

  it('survives a missing player rather than throwing while a screen is still loading', () => {
    expect(shouldShowOgRevealPopup(null, null)).toBe(false);
    expect(shouldShowOgRevealPopup(undefined, null)).toBe(false);
  });
});
