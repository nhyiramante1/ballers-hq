import { describe, expect, it } from 'vitest';

import { ogRevealedAt, shouldShowOgRevealPopup } from './og-reveal';

describe('ogRevealedAt', () => {
  it('reads the server timestamp through', () => {
    expect(
      ogRevealedAt({ id: 'p1', isFoundingMember: true, ogBadgeRevealedAt: '2026-08-24T00:00:00.000Z' }),
    ).toBe('2026-08-24T00:00:00.000Z');
  });

  /** Absent must mean "not revealed", never "unknown, so pop the celebration". */
  it('treats an absent, null or missing field as not revealed', () => {
    expect(ogRevealedAt({ id: 'p1' })).toBeNull();
    expect(ogRevealedAt({ id: 'p1', isFoundingMember: true, ogBadgeRevealedAt: null })).toBeNull();
    expect(ogRevealedAt(null)).toBeNull();
    expect(ogRevealedAt(undefined)).toBeNull();
  });
});

describe('shouldShowOgRevealPopup', () => {
  it('fires the first time a revealed instant has never been shown on this device', () => {
    expect(
      shouldShowOgRevealPopup(
        { id: 'p1', isFoundingMember: true, ogBadgeRevealedAt: null },
        { id: 'p1', isFoundingMember: true, ogBadgeRevealedAt: '2026-08-24T00:00:00.000Z' },
        null,
      ),
    ).toBe(true);
  });

  it('does not fire again once this device has already shown that exact instant', () => {
    expect(
      shouldShowOgRevealPopup(
        { id: 'p1', isFoundingMember: true, ogBadgeRevealedAt: null },
        { id: 'p1', isFoundingMember: true, ogBadgeRevealedAt: '2026-08-24T00:00:00.000Z' },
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
        { id: 'p1', isFoundingMember: true, ogBadgeRevealedAt: null },
        { id: 'p1', isFoundingMember: true, ogBadgeRevealedAt: '2026-08-24T00:00:00.000Z' },
        '2020-01-01T00:00:00.000Z',
      ),
    ).toBe(true);
  });

  it('never fires while the reveal field is absent', () => {
    expect(shouldShowOgRevealPopup({ id: 'p1' }, { id: 'p1' }, null)).toBe(false);
    expect(shouldShowOgRevealPopup(
      { id: 'p1', isFoundingMember: true },
      { id: 'p1', isFoundingMember: true },
      null,
    )).toBe(false);
  });

  it('survives a missing player rather than throwing while a screen is still loading', () => {
    expect(shouldShowOgRevealPopup(null, null, null)).toBe(false);
    expect(shouldShowOgRevealPopup(undefined, undefined, null)).toBe(false);
  });
});

/**
 * The reason the eligibility check was added. The owner kept `FOUNDING_MEMBER_CUTOFF`
 * deliberately changeable, so a profile can be stamped under one cutoff and fall outside a
 * later, earlier one. `showsFoundingBadge` already hides that person's badge; before this the
 * popup would still have told them they had earned it.
 */
describe('shouldShowOgRevealPopup and eligibility', () => {
  it('stays silent for a stamped profile that is no longer a founding member', () => {
    expect(
      shouldShowOgRevealPopup(
        { id: 'p1', isFoundingMember: false, ogBadgeRevealedAt: null },
        { id: 'p1', isFoundingMember: false, ogBadgeRevealedAt: '2026-08-24T00:00:00.000Z' },
        null,
      ),
    ).toBe(false);
  });

  it('stays silent when the server sends no eligibility at all', () => {
    expect(
      shouldShowOgRevealPopup(
        { id: 'p1', ogBadgeRevealedAt: null },
        { id: 'p1', ogBadgeRevealedAt: '2026-08-24T00:00:00.000Z' },
        null,
      ),
    ).toBe(false);
  });

  it('stays silent when the badge was already visible before this check-in', () => {
    const alreadyVisible = {
      id: 'p1',
      isFoundingMember: true,
      ogBadgeRevealedAt: '2026-08-24T00:00:00.000Z',
    };

    expect(shouldShowOgRevealPopup(alreadyVisible, alreadyVisible, null)).toBe(false);
  });

  it('stays silent when the before and after profiles are not the same account', () => {
    expect(shouldShowOgRevealPopup(
      { id: 'p1', isFoundingMember: true, ogBadgeRevealedAt: null },
      { id: 'p2', isFoundingMember: true, ogBadgeRevealedAt: '2026-08-24T00:00:00.000Z' },
      null,
    )).toBe(false);
  });
});
