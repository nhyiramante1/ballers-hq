import { describe, expect, it } from 'vitest';

import {
  experienceEntryOverlayVisible,
  experienceEntryRedirect,
  experienceProductTreeVisible,
  postSessionNavigation,
  unauthorizedClearsMode,
} from './experience-entry';

describe('experienceProductTreeVisible', () => {
  it('mounts no real or demo route underneath an unresolved launch', () => {
    expect(experienceProductTreeVisible(null)).toBe(false);
    expect(experienceProductTreeVisible('real')).toBe(true);
    expect(experienceProductTreeVisible('guest')).toBe(true);
  });
});

describe('experienceEntryRedirect', () => {
  it('moves a resolved signed-out session outside the tab tree', () => {
    expect(experienceEntryRedirect(null, false, '/')).toBe('/entry');
    expect(experienceEntryRedirect(null, false, '/profile')).toBe('/entry');
  });

  it('does not interrupt session checking or either chosen experience', () => {
    expect(experienceEntryRedirect(null, true, '/')).toBeNull();
    expect(experienceEntryRedirect('real', false, '/')).toBeNull();
    expect(experienceEntryRedirect('guest', false, '/')).toBeNull();
  });

  it('does not redirect the entry route to itself', () => {
    expect(experienceEntryRedirect(null, false, '/entry')).toBeNull();
  });
});

describe('experienceEntryOverlayVisible', () => {
  it('covers a stale authenticated route while the entry redirect lands', () => {
    expect(experienceEntryOverlayVisible(null, false, '/profile')).toBe(true);
  });

  it('covers a restored route while the session still owns the destination', () => {
    expect(experienceEntryOverlayVisible('real', true, '/')).toBe(true);
    expect(experienceEntryOverlayVisible('guest', true, '/lineup/demo')).toBe(true);
  });

  it('reveals either chosen experience as soon as session checking finishes', () => {
    expect(experienceEntryOverlayVisible('real', false, '/')).toBe(false);
    expect(experienceEntryOverlayVisible('guest', false, '/lineup/demo')).toBe(false);
  });

  it('does not hide or disable the actual entry route', () => {
    expect(experienceEntryOverlayVisible(null, true, '/entry')).toBe(false);
    expect(experienceEntryOverlayVisible(null, false, '/entry')).toBe(false);
    expect(experienceEntryOverlayVisible('real', false, '/sign-in')).toBe(false);
  });
});

describe('postSessionNavigation', () => {
  it('clears account history and lands on the choice route', () => {
    expect(postSessionNavigation(true)).toEqual({ dismissAll: true, href: '/entry' });
    expect(postSessionNavigation(false)).toEqual({ dismissAll: false, href: '/entry' });
  });
});

describe('unauthorizedClearsMode', () => {
  /**
   * The build-13 device bug. Choosing "Sign in" sets the mode to `real` before navigating, so
   * both of these routes run a real API client with no session — and every 401 used to reset
   * the mode, which `experienceEntryRedirect` then turned into a bounce back to `/entry`.
   */
  it('ignores a 401 on the two screens where being signed out is normal', () => {
    expect(unauthorizedClearsMode('/entry')).toBe(false);
    expect(unauthorizedClearsMode('/sign-in')).toBe(false);
  });

  it('still clears the mode when a session dies during real use', () => {
    expect(unauthorizedClearsMode('/')).toBe(true);
    expect(unauthorizedClearsMode('/account')).toBe(true);
    expect(unauthorizedClearsMode('/onboarding')).toBe(true);
  });

  /** The bounce itself: suppressing the reset is only worth anything if this stays put. */
  it('leaves no redirect once the mode survives the 401', () => {
    expect(experienceEntryRedirect('real', false, '/sign-in')).toBeNull();
    expect(experienceEntryRedirect(null, false, '/sign-in')).toBe('/entry');
  });
});
