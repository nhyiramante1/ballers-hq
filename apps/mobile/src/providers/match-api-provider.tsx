import { createMockApi, type MatchApi } from '@campus-ball/shared/mock';
import { SITE_URL } from '@campus-ball/shared/config';
import { createContext, type PropsWithChildren, useRef } from 'react';

import { createHttpMatchApi } from '@/lib/http-match-api';
import { AuthSessionProvider, getAuthCookie } from '@/providers/auth-session-provider';

export const MatchApiContext = createContext<MatchApi | null>(null);

export function configuredApi(): MatchApi {
  const mode = process.env.EXPO_PUBLIC_MATCH_API;
  // Development remains demoable offline. Set EXPO_PUBLIC_MATCH_API=real to exercise
  // the server locally; production builds use HTTP unless explicitly set to mock.
  if (mode === 'mock' || (__DEV__ && mode !== 'real')) return createMockApi();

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
