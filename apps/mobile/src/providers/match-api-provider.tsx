import { createFixtureState, createMockApi, type MatchApi } from '@campus-ball/shared/mock';
import { SITE_URL } from '@campus-ball/shared/config';
import { createContext, type PropsWithChildren, useRef } from 'react';

import { createHttpMatchApi } from '@/lib/http-match-api';
import { AuthSessionProvider, getAuthCookie } from '@/providers/auth-session-provider';

export const MatchApiContext = createContext<MatchApi | null>(null);

export function configuredApi(): MatchApi {
  const mode = process.env.EXPO_PUBLIC_MATCH_API;
  // Development remains demoable offline. Set EXPO_PUBLIC_MATCH_API=real to exercise
  // the server locally; production builds use HTTP unless explicitly set to mock.
  // Anchored to the real clock, not to the fixtures' historic default. CB-29: the demo
  // world used to be pinned to 2026-08-15, so once that afternoon passed mock mode showed a
  // "next match" that had already kicked off — on the screen whose only job is answering
  // whether there is a ball on. Tests still call `createFixtureState()` bare and get the
  // fixed anchor, so this moves the app without moving their determinism.
  if (mode === 'mock' || (__DEV__ && mode !== 'real')) {
    return createMockApi(createFixtureState(new Date()));
  }

  // SITE_URL is the deployed API origin, so real mode works in a native build without
  // copying a production value into local Expo configuration. Preview and local servers
  // can still override it explicitly.
  const baseUrl = process.env.EXPO_PUBLIC_API_URL ?? SITE_URL;
  return createHttpMatchApi({ baseUrl, getCookie: getAuthCookie });
}

export function MatchApiProvider({ children }: PropsWithChildren) {
  const apiRef = useRef<MatchApi | null>(null);
  apiRef.current ??= configuredApi();

  return (
    <AuthSessionProvider>
      <MatchApiContext.Provider value={apiRef.current}>{children}</MatchApiContext.Provider>
    </AuthSessionProvider>
  );
}
