import { describe, expect, it } from 'vitest';

import { accountTabLabel, notificationsCopy, showsPlayerSettings } from './organiser-account';

/** Owner, 2026-09-26: an organiser is not a player, so organising mode leaves the player's settings out. */
describe('organiser account', () => {
  it('shows player settings in playing mode and hides them in organising mode', () => {
    expect(showsPlayerSettings('playing')).toBe(true);
    expect(showsPlayerSettings('organizing')).toBe(false);
  });

  it('treats a server that sends no mode as playing — the only mode it knows', () => {
    expect(showsPlayerSettings(undefined)).toBe(true);
    expect(showsPlayerSettings(null)).toBe(true);
  });

  it('names the third tab Account for an organiser and Profile for a player', () => {
    expect(accountTabLabel('organizing')).toBe('Account');
    expect(accountTabLabel('playing')).toBe('Profile');
  });

  it('describes the one notifications switch in the words of the mode', () => {
    expect(notificationsCopy('playing').title).toBe('Match updates');
    expect(notificationsCopy('organizing').title).toBe('Fixture updates');
    expect(notificationsCopy('organizing').detail).not.toMatch(/lineups|kickoff reminders/);
  });
});
