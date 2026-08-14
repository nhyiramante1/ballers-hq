import {
  expoClient,
  getCookie as parseStoredCookie,
  storageAdapter,
} from '@better-auth/expo/client';
import { APP_SCHEME, SITE_URL } from '@campus-ball/shared/config';
import type { BetterAuthClientPlugin } from 'better-auth';
import { createAuthClient } from 'better-auth/react';
import * as SecureStore from 'expo-secure-store';
import { createContext, type PropsWithChildren, useContext } from 'react';
import { Platform } from 'react-native';

/**
 * Native fetch has no browser cookie jar. Better Auth's Expo client keeps the same
 * server-issued cookie session as the web app, but persists it in SecureStore and
 * makes it available to API requests. This avoids introducing a separate bearer-token
 * authentication mode solely for mobile.
 */
const secureStorage = storageAdapter(SecureStore);
const expoAuthPlugin = expoClient({
  scheme: APP_SCHEME,
  storagePrefix: APP_SCHEME,
  storage: SecureStore,
});

export const authClient = createAuthClient({
  baseURL: process.env.EXPO_PUBLIC_API_URL ?? (Platform.OS === 'web' ? undefined : SITE_URL),
  plugins: [
    // @better-auth/expo and better-auth resolve through different React peer sets in this
    // hoisted monorepo. Their runtime versions are both 1.6.27, but TypeScript treats the
    // otherwise-identical nested client plugin types as distinct package identities.
    expoAuthPlugin as unknown as BetterAuthClientPlugin,
  ],
});

type MobileAuthClient = typeof authClient;

const AuthClientContext = createContext<MobileAuthClient | null>(null);

export function AuthSessionProvider({ children }: PropsWithChildren) {
  return <AuthClientContext.Provider value={authClient}>{children}</AuthClientContext.Provider>;
}

export function useAuthClient(): MobileAuthClient {
  const client = useContext(AuthClientContext);
  if (!client) throw new Error('useAuthClient must be used inside AuthSessionProvider');
  return client;
}

export function getAuthCookie(): string | null {
  // Browser fetch attaches its own HttpOnly cookie. SecureStore is native-only and
  // attempting to read it on web would replace the safer browser cookie path.
  if (Platform.OS === 'web') return null;
  const storedCookie = secureStorage.getItem(`${APP_SCHEME}_cookie`);
  return parseStoredCookie(storedCookie ?? '{}') || null;
}
