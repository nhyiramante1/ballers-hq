import { describe, expect, it } from 'vitest';

import { experienceEntryOverlayVisible, experienceEntryRedirect, postSessionNavigation } from './experience-entry';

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
    expect(experienceEntryOverlayVisible(null, '/profile')).toBe(true);
  });

  it('does not hide or disable the actual entry route', () => {
    expect(experienceEntryOverlayVisible(null, '/entry')).toBe(false);
    expect(experienceEntryOverlayVisible('real', '/sign-in')).toBe(false);
  });
});

describe('postSessionNavigation', () => {
  it('clears account history and lands on the choice route', () => {
    expect(postSessionNavigation(true)).toEqual({ dismissAll: true, href: '/entry' });
    expect(postSessionNavigation(false)).toEqual({ dismissAll: false, href: '/entry' });
  });
});
