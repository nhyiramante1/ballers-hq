import { describe, expect, it } from 'vitest';

import { modeName, modeSwitchCopy, modeSwitchRefusal, showsModeSwitch } from './app-mode-switch';

describe('when the mode switch exists at all', () => {
  /**
   * §7: "Everybody else's app is exactly what it is today, which is what stops this becoming noise
   * for the players who will never use it."
   */
  it('stays off the screen until the server says the account can organise', () => {
    expect(showsModeSwitch(null)).toBe(false);
    expect(showsModeSwitch({})).toBe(false);
    expect(showsModeSwitch({ canOrganize: false })).toBe(false);
    expect(showsModeSwitch({ canOrganize: true })).toBe(true);
  });
});

describe('what switching says it costs', () => {
  /**
   * The rule that stops this becoming a trap, and the owner's reason for it: a missed at-risk match
   * is invisible until somebody's evening collapses. Both halves must always be present — what goes
   * quiet, and what does not.
   */
  it('always says what stops being pushed and what still reaches you', () => {
    for (const mode of ['playing', 'organizing'] as const) {
      const copy = modeSwitchCopy(mode);
      expect(copy.goesQuiet).not.toBe('');
      expect(copy.keeps).not.toBe('');
      expect(copy.current).not.toBe('');
      expect(copy.target).not.toBe(mode);
    }
  });

  it('promises the player their own matches either way', () => {
    const copy = modeSwitchCopy('playing');
    expect(copy.label).toBe('Switch to organising');
    expect(copy.goesQuiet).toContain('stop being pushed');
    expect(copy.keeps).toContain('Matches you are playing in still reach you');
    expect(copy.keeps).toContain('waiting when you switch back');
  });

  /** Suppressed means not pushed, never discarded — so neither direction may imply loss. */
  it('never says anything is discarded, in either direction', () => {
    for (const mode of ['playing', 'organizing'] as const) {
      const copy = modeSwitchCopy(mode);
      expect(`${copy.goesQuiet} ${copy.keeps}`).toMatch(/waiting when you switch back|Nothing is lost/);
    }
  });

  it('names the mode the way somebody would recognise it', () => {
    expect(modeName('playing')).toBe('Playing');
    expect(modeName('organizing')).toBe('Organising');
  });

  it('describes the named current mode before explaining the switch', () => {
    expect(modeSwitchCopy('playing').current).toContain('squads, matches and player profile');
    expect(modeSwitchCopy('organizing').current).toContain('fixtures and competitions you run');
  });
});

describe('the refusal', () => {
  /**
   * `canOrganize` usually keeps the control hidden, but the last fixture can end between the
   * profile load and the tap. "Forbidden" would read as "you are not allowed", and organising is
   * not a permission somebody grants.
   */
  it('says what to do rather than that you are not allowed', () => {
    const message = modeSwitchRefusal();
    expect(message).toContain('once you are running a fixture');
    expect(message.toLowerCase()).not.toContain('forbidden');
    expect(message.toLowerCase()).not.toContain('not allowed');
  });
});
