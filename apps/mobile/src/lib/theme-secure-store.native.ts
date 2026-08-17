import * as SecureStore from 'expo-secure-store';

import type { SecureStoreLike } from './theme-store';

/**
 * The keychain, on device — CV-51.
 *
 * **Already installed and already trusted with more than this.** `auth-session-provider.tsx`
 * keeps the session cookie here, so the theme preference adds no dependency and no new
 * permission — which mattered, because the memory fallback this replaces was explicitly
 * waiting on a storage package the owner would have had to install.
 *
 * A keychain is heavier than a theme preference needs, and it is what exists. The alternative
 * was asking for `@react-native-async-storage/async-storage` and blocking on an install.
 *
 * Only Metro loads this file — it resolves the `.native` extension on device and takes
 * `theme-secure-store.ts` everywhere else, which is what keeps `expo-secure-store` out of the
 * test runner's module graph entirely.
 */
export function nativeThemeStorage(): SecureStoreLike | null {
  return SecureStore;
}
