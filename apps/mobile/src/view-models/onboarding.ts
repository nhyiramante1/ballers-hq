import { CURRENT_ONBOARDING_VERSION } from '@campus-ball/shared/config';

export type OnboardingStep = 'identity' | 'squad';

export function needsOnboarding(onboardingVersion: number): boolean {
  return onboardingVersion < CURRENT_ONBOARDING_VERSION;
}

export function onboardingStepNumber(step: OnboardingStep): number {
  return step === 'identity' ? 1 : 2;
}

export function canCompleteOnboarding(squadCount: number): boolean {
  return squadCount > 0;
}
