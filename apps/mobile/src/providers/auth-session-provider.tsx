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

import { clientBuildHeaders } from '@/lib/client-build';
import { observeRequiredUpdate } from '@/lib/required-update-signal';
import { trackAppMutation } from '@/lib/app-update-safety';

/**
 * Native fetch has no browser cookie jar. Better Auth's Expo client keeps the same
 * server-issued cookie session as the web app, but persists it in SecureStore and
 * makes it available to API requests. This avoids introducing a separate bearer-token
 * authentication mode solely for mobile.
 */
/**
 * **The session cookie must survive a locked phone — owner-reported "I keep getting signed out".**
 *
 * `expo-secure-store` defaults to `WHEN_UNLOCKED` keychain accessibility, so every read of the
 * stored cookie returns `null` while the device is locked. That is the correct default for a
 * secret only a person at the screen should reach, and the wrong one for a session this app reads
 * without anybody looking: a push arrives, the notification runtime does its work against the API
 * while the phone sits locked in a pocket, the cookie reads as absent, the request goes out
 * unauthenticated, and the 401 that comes back used to be taken as proof the session had ended.
 * The sign-out was then waiting when the phone was next opened, which is why it felt random and
 * why nothing the person did seemed to cause it.
 *
 * `AFTER_FIRST_UNLOCK` is Apple's answer for exactly this: unreadable until the first unlock after
 * a reboot, readable by background work from then on. It is a real reduction in protection and a
 * deliberate one — the alternative is an app that signs you out for locking your phone.
 *
 * **This only governs writes, and only for a new Keychain item.** expo-secure-store updates an existing
 * item's data and leaves its accessibility as it was first created, so a cookie item first written
 * before build 14 keeps `WHEN_UNLOCKED`. That is guarded, not migrated: a locked-phone read throws,
 * the launch probe reads as `indeterminate`, and the 401 rule in `http-match-api` covers requests.
 *
 * **Every write goes through exactly as Better Auth sends it — #7 review, P1.** Better Auth's
 * `storageAdapter` splits a large value into `{key}.{n}` chunks, and writes `""` and then a non-JSON
 * chunk marker to the base key as its commit point. Deleting before each write, or dropping a value
 * that does not parse as a cookie jar, destroyed that marker and lost the session. Sign-out needs no
 * deletion either: it writes `{}`, which `getAuthCookie` already reads as no session.
 */
const nativeStorage = {
  getItem: (key: string) => SecureStore.getItem(key),
  setItem: (key: string, value: string) =>
    SecureStore.setItem(key, value, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK }),
};

const secureStorage = storageAdapter(nativeStorage);
const expoAuthPlugin = expoClient({
  scheme: APP_SCHEME,
  storagePrefix: APP_SCHEME,
  storage: nativeStorage,
});

export const authClient = createAuthClient({
  baseURL: process.env.EXPO_PUBLIC_API_URL ?? (Platform.OS === 'web' ? undefined : SITE_URL),
  /**
   * CV-181. **Sign-in and session traffic identifies its build too.** These requests are the ones
   * an old binary makes before it makes any other, so leaving them out would hide exactly the
   * clients the thresholds exist to find.
   */
  fetchOptions: {
    headers: clientBuildHeaders(undefined, Platform.OS),
    // Cover pending auth network writes too; the update runtime separately checks route/input safety.
    customFetchImpl: async (input, init) => {
      const finish = trackAppMutation(init?.method);
      try {
        const response = await fetch(input, init);
        if (Platform.OS !== 'web') observeRequiredUpdate(response);
        return response;
      } finally { finish(); }
    },
  },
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

/**
 * A launch hint, not an authentication decision. If the keychain is temporarily unreadable we
 * conservatively wait for the server probe instead of exposing signed-out choices to a person
 * whose session may still be valid.
 */
export function hasStoredAuthSession(): boolean {
  if (Platform.OS === 'web') return false;
  try {
    return getAuthCookie() !== null;
  } catch {
    return true;
  }
}
