import { router, usePathname } from 'expo-router';
import { useEffect } from 'react';

import { useMatchApi } from '@/hooks/use-match-api';
import { useTourStore } from '@/hooks/use-tour-store';
import { useExperienceMode } from '@/providers/experience-mode-provider';
import { needsOnboarding } from '@/view-models/onboarding';
import { needsRoleChoice } from '@/view-models/role-choice';
import { needsTour, tourAppliesTo } from '@/view-models/tour';

const EXCLUDED = new Set(['/entry', '/sign-in', '/welcome', '/onboarding', '/tour', '/join']);

/**
 * Shows the feature walkthrough to anyone who has finished setup and has not seen the
 * current tour version — CV-102.
 *
 * **Reaches existing accounts, not only fresh signups.** The dispatch's own acceptance test
 * is that a future card addition must reach people who already saw an earlier tour, and the
 * only entry point that can do that is one that checks on every app open, the same shape
 * `OnboardingRedirect` already uses for setup. `onboarding.tsx`'s own post-`finish()` push to
 * `/tour` is what makes a brand-new account see it immediately rather than waiting for a
 * second launch; this component is what makes everyone else see it at all.
 *
 * **`!needsOnboarding` is load-bearing, not incidental.** Without it, a brand-new account
 * mid-setup would be redirected to the tour before a squad exists to make sense of "Your
 * squad" — the tour describes a working app, and setup is what makes the app the one it
 * describes.
 *
 * **Best-effort by construction.** A failed `api.me()` or a failed store read simply does not
 * redirect — there is no error state here, matching `OnboardingRedirect`'s own shape and the
 * brief's rule that a failure must fall through to the app rather than block it.
 */
export function TourRedirect() {
  const api = useMatchApi();
  const pathname = usePathname();
  const { mode } = useExperienceMode();
  const store = useTourStore();

  useEffect(() => {
    if (mode !== 'real' || EXCLUDED.has(pathname)) return;
    let active = true;
    Promise.all([api.me(), store.read()])
      .then(([profile, seenVersion]) => {
        if (!active) return;
        if (needsRoleChoice(profile) || needsOnboarding(profile.onboardingVersion)) return;
        if (tourAppliesTo(profile.appMode) && needsTour(seenVersion)) router.replace('/tour');
      })
      .catch(() => {
        // Signed-out and offline states already have dedicated screens; this guard only routes.
      });
    return () => { active = false; };
  }, [api, mode, pathname, store]);

  return null;
}
