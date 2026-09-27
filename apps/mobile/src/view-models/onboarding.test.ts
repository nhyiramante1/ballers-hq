import { CURRENT_ONBOARDING_VERSION } from '@campus-ball/shared/config';
import { describe, expect, it } from 'vitest';

import { canCompleteOnboarding, needsOnboarding, onboardingStepCount, onboardingStepNumber } from './onboarding';

describe('guided onboarding decisions', () => {
  it('guides only profiles behind the current flow', () => {
    expect(needsOnboarding(0)).toBe(true);
    expect(needsOnboarding(CURRENT_ONBOARDING_VERSION)).toBe(false);
  });

  it('uses two legible steps', () => {
    expect(onboardingStepNumber('identity')).toBe(1);
    expect(onboardingStepNumber('squad')).toBe(2);
  });

  it('finishes only after the player belongs to a squad', () => {
    expect(canCompleteOnboarding(0)).toBe(false);
    expect(canCompleteOnboarding(1)).toBe(true);
  });

  it('ends an organiser’s setup at their name, with no squad required', () => {
    expect(onboardingStepCount('organizing')).toBe(1);
    expect(onboardingStepCount('playing')).toBe(2);
    expect(canCompleteOnboarding(0, 'organizing')).toBe(true);
    expect(canCompleteOnboarding(0, 'playing')).toBe(false);
  });
});
