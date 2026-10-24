import { router, usePathname } from 'expo-router';
import { useEffect } from 'react';

import { useMatchApi } from '@/hooks/use-match-api';
import { useAppMode } from '@/providers/app-mode-provider';
import { useExperienceMode } from '@/providers/experience-mode-provider';
import { needsOnboarding } from '@/view-models/onboarding';
import { needsRoleChoice } from '@/view-models/role-choice';

const EXCLUDED = new Set(['/entry', '/sign-in', '/welcome', '/onboarding', '/join']);

/** Resumes an unfinished setup after an authenticated app restart. */
export function OnboardingRedirect() {
  const api = useMatchApi();
  const pathname = usePathname();
  const { mode } = useExperienceMode();
  const { setAppMode } = useAppMode();

  useEffect(() => {
    if (mode !== 'real' || EXCLUDED.has(pathname)) return;
    let active = true;
    api.me()
      .then((profile) => {
        if (!active) return;
        // The profile is already here, so the tabs follow the account at no extra cost.
        setAppMode(profile.appMode ?? 'playing');
        // The role choice comes first: setup itself differs by mode, so it cannot start unanswered.
        if (needsRoleChoice(profile)) router.replace('/welcome');
        else if (needsOnboarding(profile.onboardingVersion)) router.replace('/onboarding');
      })
      .catch(() => {
        // Signed-out and offline states already have dedicated screens; this guard only routes.
      });
    return () => { active = false; };
  }, [api, mode, pathname, setAppMode]);

  return null;
}
