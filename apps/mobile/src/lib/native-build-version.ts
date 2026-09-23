/**
 * The non-native resolution: there is no binary here to ask — CV-181.
 *
 * **This file exists so `expo-application` never enters a non-native module graph**, the same
 * split `secure-store.ts` already makes for `expo-secure-store` and for the same reason. The
 * package touches `expo-modules-core`'s native `EventEmitter` at import time, which a plain node
 * runner does not have — so importing it from a provider took down *test collection* for every
 * file that transitively reached it. CV-51 records that this costs two whole test files silently,
 * which is worse than a failing assertion.
 *
 * Metro resolves `native-build-version.native.ts` on device and this file everywhere else.
 * `null` is the honest answer for web, which has no build number.
 */
export function nativeBuildVersion(): string | null {
  return null;
}
