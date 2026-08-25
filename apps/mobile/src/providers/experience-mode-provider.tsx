import { usePathname } from 'expo-router';
import { createContext, type PropsWithChildren, useContext, useEffect, useRef, useState } from 'react';

import { useAuthClient } from '@/providers/auth-session-provider';
import { type ExperienceMode, unauthorizedClearsMode } from '@/view-models/experience-entry';

export type { ExperienceMode } from '@/view-models/experience-entry';

type ExperienceModeContextValue = {
  mode: ExperienceMode | null;
  checkingSession: boolean;
  browseAsGuest(): void;
  useRealAccount(): void;
  returnToChoices(): void;
  /** A 401 from the API. Distinct from `returnToChoices`, which is a person pressing a button. */
  sessionExpired(): void;
};

const ExperienceModeContext = createContext<ExperienceModeContextValue | null>(null);

/**
 * Owns the boundary between the real product and the fictional review sandbox.
 *
 * The choice intentionally lives only for this app process. A guest can move through every
 * route without being asked again, while reopening the app gives an unsigned visitor the
 * honest choice again. An existing authenticated session skips the choice altogether.
 */
/**
 * How long the entry screen waits before offering the choices anyway. The session request is
 * **not** cancelled when this elapses — see the effect below.
 */
const SESSION_PROBE_MS = 1500;

export function ExperienceModeProvider({ children }: PropsWithChildren) {
  const authClient = useAuthClient();
  const pathname = usePathname();
  const [mode, setMode] = useState<ExperienceMode | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  /**
   * Read through a ref because `MatchApiProvider` builds its client once (`apiRef.current ??=`)
   * and holds whichever `sessionExpired` existed at that moment. A value captured directly
   * would be the pathname at mount and never move.
   */
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  useEffect(() => {
    let active = true;

    /**
     * **A slow answer is not a missing session — CV-114, owner-reported 2026-08-24.**
     *
     * This raced `getSession()` against a 1500 ms timer and treated the timer winning exactly
     * like "no session": `setMode('real')` never fired, so the entry screen appeared and the
     * person signed in again. **The account was never signed out.** Production shows the
     * damage — one account with eleven session rows created every day or two, almost all with
     * `updated_at === created_at`, meaning they were issued and then never used again.
     *
     * The window exists for a real reason and is kept: the entry screen must stay usable when
     * the auth service is unreachable. What changes is that **losing the race no longer decides
     * anything.** The real request stays alive, and if it comes back with a session the app
     * switches to the real account then — so a cold serverless start or a slow phone network
     * costs a moment on the choices screen instead of a login.
     */
    let settled = false;
    const timer = setTimeout(() => {
      if (active && !settled) setCheckingSession(false);
    }, SESSION_PROBE_MS);

    authClient.getSession()
      .then((session: { data?: unknown } | null | undefined) => {
        settled = true;
        if (active && session?.data) setMode('real');
      })
      .catch(() => {
        // A visitor can still browse the bundled demo if the auth service is unavailable.
        settled = true;
      })
      .finally(() => {
        clearTimeout(timer);
        if (active) setCheckingSession(false);
      });
    return () => { active = false; clearTimeout(timer); };
  }, [authClient]);

  return (
    <ExperienceModeContext.Provider
      value={{
        mode,
        checkingSession,
        browseAsGuest: () => setMode('guest'),
        useRealAccount: () => setMode('real'),
        returnToChoices: () => setMode(null),
        sessionExpired: () => { if (unauthorizedClearsMode(pathnameRef.current)) setMode(null); },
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
