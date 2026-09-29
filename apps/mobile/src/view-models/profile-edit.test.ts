import type { PlayerSummary } from '@campus-ball/shared/contract';
import { describe, expect, it } from 'vitest';

import { SOCIAL_PLATFORM_OPTIONS, socialPlatformLabel } from './social-platform';

import {
  accountControls,
  profileFormErrors,
  profileFormFrom,
  profileUpdateFrom,
  togglePosition,
  type ProfileForm,
} from './profile-edit';

function player(overrides: Partial<PlayerSummary> = {}): PlayerSummary {
  return {
    id: 'user-1',
    displayName: 'Ama',
    nickname: null,
    avatarUrl: null,
    snapHandle: 'ama.b',
    positions: ['mid'],
    jerseyNo: 10,
    rating: 80,
    isProvisional: false,
    matchesPlayed: 6,
    badge: 'usually',
    showRate: 0.8,
    punctualityMinutes: 0,
    isFoundingMember: false,
  ogBadgeRevealedAt: null,
    ...overrides,
  };
}

const formFor = (p: PlayerSummary, overrides: Partial<ProfileForm> = {}): ProfileForm =>
  ({ ...profileFormFrom(p), ...overrides });

describe('profileFormFrom', () => {
  it('shows a null handle and jersey as empty text rather than the word null', () => {
    const form = profileFormFrom(player({ snapHandle: null, jerseyNo: null }));
    expect(form.snapHandle).toBe('');
    expect(form.jerseyNo).toBe('');
  });
});

/**
 * The rule this whole file serves, from `updateProfileInput`'s docblock: absent means leave
 * it alone, null means clear it. Every case below is one way of getting that wrong.
 */
describe('profileUpdateFrom', () => {
  it('sends nothing at all when nothing changed', () => {
    const p = player();
    // Not an empty object: a Save that always posts rewrites every field on every tap and
    // reports success for an operation that did nothing.
    expect(profileUpdateFrom(p, profileFormFrom(p))).toBeNull();
  });

  it('omits the fields that did not change', () => {
    const p = player();
    const update = profileUpdateFrom(p, formFor(p, { displayName: 'Ama B' }));

    expect(update).toEqual({ displayName: 'Ama B' });
    // The failure this pins: a payload carrying snapHandle and jerseyNo unchanged is how a
    // second editor's change is silently overwritten.
    expect(update).not.toHaveProperty('snapHandle');
    expect(update).not.toHaveProperty('jerseyNo');
  });

  it('sends null, not empty string, when a handle is cleared', () => {
    const p = player();
    // `""` is a handle of length zero and the schema's .min(2) refuses it, so the reader
    // would be told their input was invalid when they had asked to remove it.
    expect(profileUpdateFrom(p, formFor(p, { snapHandle: '' }))).toEqual({ snapHandle: null });
  });

  it('sets and clears the optional football nickname without rewriting the account name', () => {
    const p = player();
    expect(profileUpdateFrom(p, formFor(p, { nickname: 'Magic' }))).toEqual({ nickname: 'Magic' });

    const named = player({ nickname: 'Magic' });
    expect(profileUpdateFrom(named, formFor(named, { nickname: '' }))).toEqual({ nickname: null });
  });

  it('sends null, not zero, when a jersey number is cleared', () => {
    const p = player();
    // `Number('')` is 0, which is a jersey number the server refuses rather than an erasure.
    expect(profileUpdateFrom(p, formFor(p, { jerseyNo: '' }))).toEqual({ jerseyNo: null });
  });

  it('treats an edit that returns to the original as no change', () => {
    const p = player();
    const touched = formFor(p, { displayName: 'Something else' });
    const returned = { ...touched, displayName: p.displayName };

    // A dirty-flag implementation sends this; comparing against the loaded player does not.
    expect(profileUpdateFrom(p, returned)).toBeNull();
  });

  it('ignores surrounding whitespace rather than treating it as an edit', () => {
    const p = player();
    expect(profileUpdateFrom(p, formFor(p, { displayName: '  Ama  ' }))).toBeNull();
  });

  it('treats reordering positions as a change, because order is the primary', () => {
    const p = player({ positions: ['mid', 'fwd'] });
    const update = profileUpdateFrom(p, formFor(p, { positions: ['fwd', 'mid'] }));

    // A set comparison would call this unchanged. Index 0 is the primary position, so
    // swapping them is exactly the edit somebody meant to make.
    expect(update).toEqual({ positions: ['fwd', 'mid'] });
  });

  it('does not report a change when the handle differs only by @ or case', () => {
    // The comparison decides whether anything is sent at all. Comparing raw text against a
    // stored normalised handle reports a change every time somebody retypes their own handle
    // with an @, and posts a no-op.
    const p = player({ snapHandle: 'ama.b' });
    expect(profileUpdateFrom(p, formFor(p, { snapHandle: '@Ama.B' }))).toBeNull();
  });

  it('does not send a null handle for somebody who never had one', () => {
    const p = player({ snapHandle: null });
    expect(profileUpdateFrom(p, profileFormFrom(p))).toBeNull();
  });
});

describe('social platform (C3)', () => {
  it('reads a missing platform as Snapchat and sends a platform only when it changes', () => {
    const legacy = player({ socialPlatform: undefined });
    expect(profileFormFrom(legacy).socialPlatform).toBe('snapchat');
    expect(profileUpdateFrom(legacy, profileFormFrom(legacy))).toBeNull();

    expect(profileUpdateFrom(legacy, formFor(legacy, { socialPlatform: 'instagram' })))
      .toEqual({ socialPlatform: 'instagram' });

    const insta = player({ socialPlatform: 'instagram' });
    expect(profileUpdateFrom(insta, formFor(insta, { socialPlatform: 'snapchat' })))
      .toEqual({ socialPlatform: 'snapchat' });
  });

  it('labels the handle by its platform, Snapchat by default', () => {
    expect(SOCIAL_PLATFORM_OPTIONS).toEqual([
      { value: 'snapchat', label: 'Snapchat' },
      { value: 'instagram', label: 'Instagram' },
      { value: 'x', label: 'X' },
      { value: 'other', label: 'Other' },
    ]);
    expect(socialPlatformLabel(undefined)).toBe('Snapchat');
    expect(socialPlatformLabel('instagram')).toBe('Instagram');
    expect(socialPlatformLabel('x')).toBe('X');
    expect(socialPlatformLabel('other')).toBe('Social');
  });
});

describe('profileFormErrors', () => {
  const p = player();

  it('refuses an emptied display name, which is not a thing you can have none of', () => {
    expect(profileFormErrors(formFor(p, { displayName: '' }))).toContain('display_name_too_short');
  });

  it('allows an emptied handle and jersey, because those are nullable', () => {
    expect(profileFormErrors(formFor(p, { snapHandle: '', jerseyNo: '' }))).toEqual([]);
  });

  it('rejects a jersey that is not a plain whole number', () => {
    // Number() accepts all three of these in ways the reader would not expect: '' is 0,
    // '1.5' is 1.5, '-3' is -3.
    for (const jerseyNo of ['12abc', '1.5', '-3']) {
      expect(profileFormErrors(formFor(p, { jerseyNo }))).toContain('jersey_not_a_number');
    }
  });

  it('holds the contract bounds so the reader is told which field is wrong', () => {
    expect(profileFormErrors(formFor(p, { jerseyNo: '0' }))).toContain('jersey_out_of_range');
    expect(profileFormErrors(formFor(p, { jerseyNo: '100' }))).toContain('jersey_out_of_range');
    expect(profileFormErrors(formFor(p, { snapHandle: 'a' }))).toContain('snap_handle_too_short');
    expect(profileFormErrors(formFor(p, { nickname: 'x'.repeat(25) }))).toContain('nickname_too_long');
  });

  it('measures the handle the SERVER will keep, not the text that was typed', () => {
    /**
     * Codex New's blocker, found independently on both halves of CB-31. `"@@"` is two
     * characters, so a raw min(2) accepts it — and the server strips leading `@` and stores
     * an empty handle from a request that looked valid at every layer.
     */
    expect(profileFormErrors(formFor(p, { snapHandle: '@@' }))).toContain('snap_handle_too_short');
    expect(profileFormErrors(formFor(p, { snapHandle: '@a' }))).toContain('snap_handle_too_short');
    // And a normal handle with one @ is still fine, since normalising is not rejecting.
    expect(profileFormErrors(formFor(p, { snapHandle: '@ama.b' }))).toEqual([]);
  });

  it('refuses a third position, matching the owner two-position decision', () => {
    expect(profileFormErrors(formFor(p, { positions: ['gk', 'def', 'mid'] })))
      .toContain('too_many_positions');
  });
});

describe('togglePosition', () => {
  it('adds and removes', () => {
    expect(togglePosition(['mid'], 'fwd')).toEqual(['mid', 'fwd']);
    expect(togglePosition(['mid', 'fwd'], 'mid')).toEqual(['fwd']);
  });

  it('drops the oldest at the cap rather than ignoring the tap', () => {
    // A chip that silently does nothing reads as broken — F-2. Somebody at two positions
    // tapping a third has plainly said what they want.
    expect(togglePosition(['gk', 'def'], 'fwd')).toEqual(['def', 'fwd']);
  });
});

/**
 * CB-31, round two. Codex New found that the save-race fix was untestable where it lived:
 * reverting `busy` to `pending` in the screen restored the original behaviour and all 162
 * mobile tests stayed green. These are the assertions that now fail when it does.
 */
describe('accountControls', () => {
  const controls = (overrides: Partial<Parameters<typeof accountControls>[0]> = {}) =>
    accountControls({ signingOut: false, saving: false, hasChanges: true, errorCount: 0, ...overrides });

  it('locks the editor while a save is in flight', () => {
    /**
     * The data-loss bug this exists to prevent: with the fields live during a write, somebody
     * keeps typing, and the response's setForm overwrites the edits made after it was sent.
     * A second tap sends a second request whose responses can also land out of order.
     */
    const c = controls({ saving: true });
    expect(c.fieldsDisabled).toBe(true);
    expect(c.saveDisabled).toBe(true);
  });

  it('locks sign out during a save, not only during a sign out', () => {
    // Signing out mid-write drops the session under a request whose response then arrives
    // for a screen that has navigated away.
    expect(controls({ saving: true }).signOutDisabled).toBe(true);
  });

  it('locks the editor while signing out', () => {
    expect(controls({ signingOut: true }).fieldsDisabled).toBe(true);
  });

  it('hides Save when there is nothing to save, rather than disabling it', () => {
    // A Save that is always present reports success for an operation that did nothing.
    expect(controls({ hasChanges: false }).saveVisible).toBe(false);
  });

  it('shows Save but refuses it while a field is invalid', () => {
    // Different state from having nothing to do: here an edit exists and the per-field
    // message says which one is wrong.
    const c = controls({ errorCount: 1 });
    expect(c.saveVisible).toBe(true);
    expect(c.saveDisabled).toBe(true);
  });

  it('leaves everything usable when idle with a real change', () => {
    expect(controls()).toEqual({
      fieldsDisabled: false, saveVisible: true, saveDisabled: false, signOutDisabled: false,
    });
  });
});
