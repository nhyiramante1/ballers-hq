import { createMockApi, type MatchApi } from '@campus-ball/shared/mock';
import { createContext, type PropsWithChildren, useRef } from 'react';
import { Platform } from 'react-native';

import { createHttpMatchApi } from '@/lib/http-match-api';
import { AuthSessionProvider, getAuthCookie } from '@/providers/auth-session-provider';

export const MatchApiContext = createContext<MatchApi | null>(null);

function configuredApi(): MatchApi {
  const mode = process.env.EXPO_PUBLIC_MATCH_API;
  // Development remains demoable offline. Set EXPO_PUBLIC_MATCH_API=real to exercise
  // the server locally; production builds use HTTP unless explicitly set to mock.
  if (mode === 'mock' || (__DEV__ && mode !== 'real')) return createMockApi();

  const configuredBase = process.env.EXPO_PUBLIC_API_URL;
  const baseUrl = configuredBase ?? (Platform.OS === 'web' ? '' : null);
  if (baseUrl === null) {
    throw new Error('EXPO_PUBLIC_API_URL is required for the native real API');
  }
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
