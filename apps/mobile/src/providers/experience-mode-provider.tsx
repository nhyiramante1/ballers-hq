import { useGlobalSearchParams, usePathname } from 'expo-router';
import { createContext, type PropsWithChildren, useContext, useEffect, useState } from 'react';

import { useAuthClient } from '@/providers/auth-session-provider';
import type { ExperienceMode } from '@/view-models/experience-entry';

export type { ExperienceMode } from '@/view-models/experience-entry';

type ExperienceModeContextValue = {
  mode: ExperienceMode | null;
  checkingSession: boolean;
  browseAsGuest(): void;
  useRealAccount(): void;
  returnToChoices(): void;
};

const ExperienceModeContext = createContext<ExperienceModeContextValue | null>(null);

/**
 * Owns the boundary between the real product and the fictional review sandbox.
 *
 * The choice intentionally lives only for this app process. A guest can move through every
 * route without being asked again, while reopening the app gives an unsigned visitor the
 * honest choice again. An existing authenticated session skips the choice altogether.
 */
export function ExperienceModeProvider({ children }: PropsWithChildren) {
  const authClient = useAuthClient();
  const pathname = usePathname();
  const params = useGlobalSearchParams<{ preview?: string }>();
  const previewsOnboarding = __DEV__ && pathname === '/onboarding' && params.preview === '1';
  const [mode, setMode] = useState<ExperienceMode | null>(previewsOnboarding ? 'real' : null);
  const [checkingSession, setCheckingSession] = useState(!previewsOnboarding);

  useEffect(() => {
    if (previewsOnboarding) {
      setMode('real');
      setCheckingSession(false);
      return;
    }
    let active = true;
    // The entry screen must remain useful when the auth service is asleep or unreachable.
    // A retained session normally resolves immediately; after this short window, show the
    // choices and let an actual sign-in surface any connectivity issue explicitly.
    Promise.race([
      authClient.getSession(),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
    ])
      .then((session: { data?: unknown } | null | undefined) => {
        if (active && session?.data) setMode('real');
      })
      .catch(() => {
        // A visitor can still browse the bundled demo if the auth service is unavailable.
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => { active = false; };
  }, [authClient, previewsOnboarding]);

  return (
    <ExperienceModeContext.Provider
      value={{
        mode,
        checkingSession,
        browseAsGuest: () => setMode('guest'),
        useRealAccount: () => setMode('real'),
        returnToChoices: () => setMode(null),
      }}>
      {children}
    </ExperienceModeContext.Provider>
  );
}

export function useExperienceMode(): ExperienceModeContextValue {
  const value = useContext(ExperienceModeContext);
  if (!value) throw new Error('useExperienceMode must be used inside ExperienceModeProvider');
  return value;
}
