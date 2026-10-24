import { router, usePathname } from 'expo-router';
import {
  createContext,
  type PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';

import { hasStoredAuthSession, useAuthClient } from '@/providers/auth-session-provider';
import type { ExperienceMode } from '@/view-models/experience-entry';
import {
  type ExperienceEffect,
  type ExperienceEvent,
  experienceReducer,
  initialExperienceState,
  sessionProbeOutcome,
} from '@/view-models/experience-session';

export type { ExperienceMode } from '@/view-models/experience-entry';

type ExperienceModeContextValue = {
  mode: ExperienceMode | null;
  checkingSession: boolean;
  sessionUnavailable: boolean;
  browseAsGuest(): void;
  useRealAccount(): void;
  returnToChoices(): void;
  retrySession(): void;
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
 *
 * **Every decision about that lives in `view-models/experience-session`, and none of it lives
 * here — CV-180 round three.** What is left is the part that genuinely needs the platform:
 * calling `getSession`, holding `setTimeout`, hearing `AppState`. This file chooses nothing, so
 * there is nothing in it a test cannot reach. The two previous rounds put the state in closures
 * inside this component, which is why a dead recovery branch could ship twice.
 */
export function ExperienceModeProvider({ children }: PropsWithChildren) {
  const authClient = useAuthClient();
  const pathname = usePathname();
  /**
   * Read through a ref because `MatchApiProvider` builds its client once (`apiRef.current ??=`)
   * and holds whichever `sessionExpired` existed at that moment. A value captured directly
   * would be the pathname at mount and never move.
   */
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  const [state, setState] = useState(initialExperienceState);
  const stateRef = useRef(state);
  const mountedRef = useRef(true);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const dispatchRef = useRef<(event: ExperienceEvent) => void>(() => undefined);

  const perform = useCallback((effect: ExperienceEffect) => {
    const send = (event: ExperienceEvent) => dispatchRef.current(event);
    switch (effect.type) {
      case 'probe':
        /**
         * A rejection and a `{ data: null, error }` body are the same event to us — the question
         * was not answered — so both arrive as the outcome the reducer retries on.
         */
        void authClient.getSession()
          .then((result: { data?: unknown; error?: unknown } | null | undefined) => send({
            type: 'probe-answered',
            generation: effect.generation,
            outcome: sessionProbeOutcome(result),
          }))
          .catch(() => send({
            type: 'probe-answered',
            generation: effect.generation,
            outcome: sessionProbeOutcome(null),
          }));
        return;
      /**
       * Timers are never cancelled individually. One that fires after the reducer has moved on
       * carries a stale generation or lands on a closed cycle and is dropped there, which is why
       * this file does not have to track which timer belongs to which attempt.
       */
      case 'schedule-retry':
        timersRef.current.push(setTimeout(
          () => send({ type: 'retry-due', generation: effect.generation }),
          effect.delayMs,
        ));
        return;
      case 'schedule-grace':
        timersRef.current.push(setTimeout(() => send({ type: 'grace-elapsed' }), effect.delayMs));
        return;
      case 'enter-real-app':
        // Let the invite route consume its saved code before the default launch landing.
        if (pathnameRef.current === '/join') return;
        router.replace('/');
        return;
    }
  }, [authClient]);

  dispatchRef.current = (event: ExperienceEvent) => {
    if (!mountedRef.current) return;
    const step = experienceReducer(stateRef.current, event);
    if (step.state !== stateRef.current) {
      stateRef.current = step.state;
      setState(step.state);
    }
    step.effects.forEach(perform);
  };

  useEffect(() => {
    mountedRef.current = true;
    const timers = timersRef.current;
    // #268 design-only entry: always a fictional guest world, never an account session.
    const design = __DEV__ && typeof window !== 'undefined'
      && ['a', 'b', 'implementation'].includes(new URLSearchParams(window.location.search).get('homeDesign') ?? '');
    if (design) dispatchRef.current({ type: 'chose', mode: 'guest' });
    else dispatchRef.current({ type: 'launch', storedSession: hasStoredAuthSession() });

    /**
     * **The second chance a finite backoff needs.** A launch with no signal gives up after three
     * retries; coming back to the app is when asking again is worth something. The reducer decides
     * whether this does anything — it is ignored while a request is already in flight.
     */
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') dispatchRef.current({ type: 'foreground' });
    });

    return () => {
      mountedRef.current = false;
      subscription.remove();
      for (const timer of timers) clearTimeout(timer);
      timers.length = 0;
    };
  }, []);

  const value = useMemo<ExperienceModeContextValue>(() => ({
    mode: state.mode,
    checkingSession: state.covered,
    sessionUnavailable: state.mode === null
      && state.storedSession
      && state.cycle.phase === 'exhausted',
    browseAsGuest: () => dispatchRef.current({ type: 'chose', mode: 'guest' }),
    useRealAccount: () => dispatchRef.current({ type: 'chose', mode: 'real' }),
    returnToChoices: () => dispatchRef.current({ type: 'chose', mode: null }),
    retrySession: () => dispatchRef.current({ type: 'foreground' }),
    sessionExpired: () => dispatchRef.current({
      type: 'unauthorized',
      pathname: pathnameRef.current,
    }),
  }), [state]);

  return (
    <ExperienceModeContext.Provider value={value}>
      {children}
    </ExperienceModeContext.Provider>
  );
}

export function useExperienceMode(): ExperienceModeContextValue {
  const value = useContext(ExperienceModeContext);
  if (!value) throw new Error('useExperienceMode must be used inside ExperienceModeProvider');
  return value;
}
