import type { SecureStoreLike } from './theme-store';

/**
 * The non-native resolution: there is no keychain here — CV-51.
 *
 * **This file exists so `expo-secure-store` never enters a non-native module graph.**
 * Importing it at module scope from the provider broke *test collection* for every file that
 * transitively reached it: the package's entry references `__DEV__`, which React Native
 * defines and a plain node runner does not. Two mobile test files stopped collecting, which
 * is worse than a failing assertion — a file that does not run reports as coverage.
 *
 * Metro resolves `theme-secure-store.native.ts` on device and this file everywhere else, the
 * same mechanism `app-tabs.web.tsx` already uses. Vitest has no platform-extension
 * resolution, so it lands here and the expo import is simply absent.
 *
 * Returning `null` is not a fallback decision: `createDefaultThemeStore` still prefers Web
 * Storage, which is what actually persists the preference on web.
 */
export function nativeThemeStorage(): SecureStoreLike | null {
  return null;
}
