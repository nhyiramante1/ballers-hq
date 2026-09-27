import { CURRENT_ONBOARDING_VERSION } from '@campus-ball/shared/config';
import { describe, expect, it } from 'vitest';

import {
  DEFAULT_ROLE,
  GUEST_ENTRY_ROUTE,
  needsRoleChoice,
  ROLE_OPTIONS,
  ROLE_SWITCH_PATH,
  roleChoiceContinueLabel,
  roleChoiceDestination,
} from './role-choice';

describe('role choice', () => {
  it('offers exactly the two modes, playing first', () => {
    expect(ROLE_OPTIONS.map((option) => option.mode)).toEqual(['playing', 'organizing']);
  });

  it('asks only when the server says the account has not answered', () => {
    const done = { onboardingVersion: CURRENT_ONBOARDING_VERSION };
    expect(needsRoleChoice({ ...done, appModeChosen: false })).toBe(true);
    expect(needsRoleChoice({ ...done, appModeChosen: true })).toBe(false);
  });

  it('never asks when the server does not know the question', () => {
    expect(needsRoleChoice({ onboardingVersion: 0 })).toBe(false);
  });

  it('leads a new account into setup and an existing one into the app', () => {
    expect(roleChoiceDestination(0)).toBe('/onboarding');
    expect(roleChoiceDestination(CURRENT_ONBOARDING_VERSION)).toBe('/');
  });

  it('names the action only once a mode is picked', () => {
    expect(roleChoiceContinueLabel(null, false)).toBe('Choose one to continue');
    expect(roleChoiceContinueLabel('playing', false)).toBe('Start playing');
    expect(roleChoiceContinueLabel('organizing', false)).toBe('Start organising');
    expect(roleChoiceContinueLabel('organizing', true)).toBe('Saving…');
  });

  it('points at the Mode section people actually reach from Profile', () => {
    expect(ROLE_SWITCH_PATH).toEqual(['Profile', 'Account', 'Mode']);
  });
});

/** Owner, 2026-09-26: most people are here to play, so playing is chosen before anyone taps. */
describe('the player default', () => {
  it('starts with playing selected, so a player continues in one tap', () => {
    expect(DEFAULT_ROLE).toBe('playing');
    expect(roleChoiceContinueLabel(DEFAULT_ROLE, false)).toBe('Start playing');
  });

  /** Owner, 2026-09-27: the roles stay separate, and neither card is left without its example. */
  it('names organising as organising only, and labels both examples', () => {
    const organise = ROLE_OPTIONS.find((option) => option.mode === 'organizing')!;
    expect(organise.title).toBe('I’ll only organise');
    expect(organise.body).toMatch(/won’t be playing/);
    expect(ROLE_OPTIONS.every((option) => option.previewLabel.length > 0)).toBe(true);
  });

  it('sends the guest demo to the role choice every time', () => {
    expect(GUEST_ENTRY_ROUTE).toBe('/welcome');
  });
});
