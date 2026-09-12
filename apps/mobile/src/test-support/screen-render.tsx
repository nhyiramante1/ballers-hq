import type { MatchApi } from '@campus-ball/shared/mock';
import { createContext, createElement, type ComponentType, type ReactNode, useContext } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import {
  assertStaticScreenStateConsumed,
  clearStaticScreenState,
  primeStaticScreenState,
  USE_INITIAL_SCREEN_STATE,
} from './static-screen-state';

type ExperienceFake = {
  mode: 'real' | 'guest' | null;
  checkingSession: boolean;
  browseAsGuest(): void;
  useRealAccount(): void;
  returnToChoices(): void;
  sessionExpired(): void;
};

type ScreenFakes = {
  api: MatchApi;
  auth: { getSession(): Promise<never>; signOut(): Promise<never> };
  experience: ExperienceFake;
  params: Record<string, string>;
  pathname: string;
  values: Record<string, unknown>;
};

const uncalled = (name: string): never => {
  throw new Error(`${name} ran during a static screen render`);
};

const StaticScreenContext = createContext<ScreenFakes | null>(null);

function useStaticScreenFakes() {
  const value = useContext(StaticScreenContext);
  if (!value) throw new Error('Static screen fake read outside renderStaticScreen');
  return value;
}

export const staticRouter = {
  back: () => uncalled('router.back'),
  canDismiss: () => false,
  dismissAll: () => uncalled('router.dismissAll'),
  push: () => uncalled('router.push'),
  replace: () => uncalled('router.replace'),
};

export const useStaticRouteParams = () => useStaticScreenFakes().params;
export const useStaticPathname = () => useStaticScreenFakes().pathname;
export const useStaticMatchApi = () => useStaticScreenFakes().api;
export const useStaticAuthClient = () => useStaticScreenFakes().auth;
export const useStaticExperienceMode = () => useStaticScreenFakes().experience;
export const useStaticScreenValue = <Value,>(name: string) => useStaticScreenFakes().values[name] as Value;

export type StaticScreenOptions = {
  api: MatchApi;
  params?: Record<string, string>;
  pathname?: string;
  state?: readonly (unknown | typeof USE_INITIAL_SCREEN_STATE)[];
  values?: Record<string, unknown>;
};

/**
 * Renders a mobile screen through React DOM Server and the mobile-fast `react-native-web` alias.
 * The wrapper supplies explicit route, API, auth, and experience-mode fakes. Unexpected navigation
 * or auth work throws; the caller chooses the concrete API behavior rather than receiving a
 * generic recorder that accepts any method call.
 *
 * Static markup does not run effects or taps. `state` may therefore seed one screen render with
 * already-loaded values. Setters are inert for that render, and nested components return to real
 * React state once the supplied sequence is exhausted. This helper proves rendered composition,
 * not lifecycle, interaction, native safe-area layout, or visual appearance.
 */
export function renderStaticScreen(
  Screen: ComponentType,
  { api, params = {}, pathname = '/', state = [], values = {} }: StaticScreenOptions,
) {
  const auth = {
    getSession: () => Promise.reject(uncalled('auth.getSession')),
    signOut: () => Promise.reject(uncalled('auth.signOut')),
  };
  const experience: ExperienceFake = {
    mode: 'real',
    checkingSession: false,
    browseAsGuest: () => uncalled('experience.browseAsGuest'),
    useRealAccount: () => uncalled('experience.useRealAccount'),
    returnToChoices: () => uncalled('experience.returnToChoices'),
    sessionExpired: () => uncalled('experience.sessionExpired'),
  };

  primeStaticScreenState(state);
  try {
    const markup = renderToStaticMarkup(
      createElement(
        StaticScreenContext.Provider,
        { value: { api, auth, experience, params, pathname, values } },
        createElement(Screen),
      ) as ReactNode,
    );
    assertStaticScreenStateConsumed();
    return markup;
  } finally {
    clearStaticScreenState();
  }
}

export { USE_INITIAL_SCREEN_STATE };
