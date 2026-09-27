import { CURRENT_ONBOARDING_VERSION } from '@campus-ball/shared/config';
import type { AppMode } from '@campus-ball/shared/contract';

export type OnboardingStep = 'identity' | 'squad';

export function needsOnboarding(onboardingVersion: number): boolean {
  return onboardingVersion < CURRENT_ONBOARDING_VERSION;
}

export function onboardingStepNumber(step: OnboardingStep): number {
  return step === 'identity' ? 1 : 2;
}

/**
 * **An organiser does not need a squad — owner, 2026-09-26.** The squad step exists because a
 * player's whole app runs through one; an organiser may be a paid coordinator who belongs to none of
 * the squads they run fixtures for (`arrange.tsx`), so their setup ends at their name.
 */
export function onboardingStepCount(mode: AppMode): 1 | 2 {
  return mode === 'organizing' ? 1 : 2;
}

export function canCompleteOnboarding(squadCount: number, mode: AppMode = 'playing'): boolean {
  return mode === 'organizing' || squadCount > 0;
}
