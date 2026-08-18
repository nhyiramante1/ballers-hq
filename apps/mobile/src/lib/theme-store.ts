/**
 * Persistence seam for the theme preference.
 *
 * This file is deliberately free of React and React Native imports so the logic is
 * testable without a renderer, and so the platform adapters below stay the only place
 * that knows where the value is actually kept.
 *
 * **Why the interface is async when localStorage is sync.** The native adapter will be
 * `@react-native-async-storage/async-storage` (or expo-secure-store), both of which are
 * promise-based. A sync interface would fit today's web implementation and then force a
 * rewrite of every caller the day the native package is installable. Paying the `await`
 * now makes that swap a one-file change — see `createDefaultThemeStore` below.
 */

export type ThemePreference = 'light' | 'dark' | 'system';

export type ThemeMode = 'light' | 'dark';

/** Namespaced so it cannot collide with anything else on the web origin. */
export const THEME_PREFERENCE_KEY = 'campus-ball.theme-preference';

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system';
}

export interface ThemeStore {
  read(): Promise<ThemePreference | null>;
  write(preference: ThemePreference): Promise<void>;
  /**
   * Whether a written preference survives a restart.
   *
   * The toggle reads this rather than branching on platform. `DESIGN_DIRECTION.md`'s rule
   * is that a control which silently forgets is worse than no control, so the control is
   * only offered where the answer is true. When a native storage package lands, that
   * adapter reports `true` and the toggle appears on device with no other change.
   */
  readonly persists: boolean;
}

/**
 * Resolves a stored preference plus the OS setting into the mode actually rendered.
 *
 * An unknown system scheme falls back to dark rather than light. The app has shipped
 * dark-only by intent (see DESIGN_DIRECTION.md), so an indeterminate answer must not
 * quietly flip someone into a theme they never chose.
 */
export function resolveThemeMode(
  preference: ThemePreference,
  systemScheme: ThemeMode | null | undefined,
): ThemeMode {
  if (preference !== 'system') return preference;
  return systemScheme === 'light' ? 'light' : 'dark';
}

/** The order the toggle cycles through. `system` last, so the two explicit choices come first. */
const PREFERENCE_CYCLE: readonly ThemePreference[] = ['dark', 'light', 'system'];

/**
 * The next preference when the control is activated.
 *
 * A cycling control rather than a two-state switch because the preference has three
 * values, and `system` is the only one that keeps following the OS after the user has
 * expressed an opinion. A two-state switch would have to either drop it — stranding
 * anyone who wants the app to track their phone — or hide it behind a second control.
 *
 * Pure and exported so the cycle is tested without a renderer, and so the label a screen
 * reader announces is derived from the same function that performs the change.
 */
export function nextThemePreference(current: ThemePreference): ThemePreference {
  const index = PREFERENCE_CYCLE.indexOf(current);
  return PREFERENCE_CYCLE[(index + 1) % PREFERENCE_CYCLE.length] ?? 'dark';
}

/** The minimum of the Web Storage API this needs — injectable so tests need no DOM. */
export type WebStorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

/**
 * Every access is wrapped because Web Storage throws rather than returning null in
 * several real conditions — Safari private browsing, disabled cookies, exceeded quota.
 * A theme preference is never worth taking the app down for, so failures degrade to
 * "no stored preference" instead of propagating.
 */
export function createWebThemeStore(storage: WebStorageLike): ThemeStore {
  return {
    persists: true,
    async read() {
      try {
        const raw = storage.getItem(THEME_PREFERENCE_KEY);
        return isThemePreference(raw) ? raw : null;
      } catch {
        return null;
      }
    },
    async write(preference) {
      try {
        storage.setItem(THEME_PREFERENCE_KEY, preference);
      } catch {
        // Preference simply will not survive a reload. Nothing else is affected.
      }
    },
  };
}

/** The minimum of `expo-secure-store` this needs — injectable, so this file imports nothing. */
import type { SecureStoreLike } from './secure-store-types';

/** Re-exported so this module's existing callers are undisturbed by CV-83's move. */
export type { SecureStoreLike };

/**
 * The native adapter — CV-51, and the whole reason light mode was unreachable on a phone.
 *
 * **`expo-secure-store` rather than a new dependency**: it is already installed and already
 * carries the auth session (`auth-session-provider.tsx`), so this needs no install — which
 * matters, because installs in this project belong to the owner and that is exactly what the
 * memory fallback was waiting for.
 *
 * **The module is passed in rather than imported**, keeping the promise this file's own
 * docblock makes: no React Native imports here, so every rule stays testable without a
 * renderer or a device. The provider does the wiring, because the provider is already a
 * native file.
 *
 * **`persists: true` is the point of the whole change.** `ThemeToggle` renders nothing while
 * it is false — DESIGN_DIRECTION's rule that a control which silently forgets is worse than
 * no control — so light mode was built, persisted on web, and invisible on device.
 *
 * Failures degrade to "no stored preference" exactly as the web adapter does. The keychain
 * can be unavailable on a locked device or a misconfigured build, and a theme preference is
 * never worth taking the app down for.
 */
export function createSecureStoreThemeStore(secureStore: SecureStoreLike): ThemeStore {
  return {
    persists: true,
    async read() {
      try {
        const raw = await secureStore.getItemAsync(THEME_PREFERENCE_KEY);
        return isThemePreference(raw) ? raw : null;
      } catch {
        return null;
      }
    },
    async write(preference) {
      try {
        await secureStore.setItemAsync(THEME_PREFERENCE_KEY, preference);
      } catch {
        // The choice holds for this session and is gone on restart. Silent by design: a
        // failed keychain write must not interrupt somebody changing a theme.
      }
    },
  };
}

/**
 * Session-only fallback. **No longer reached on native** — `createDefaultThemeStore` now
 * prefers the secure store there — but kept for tests and for any platform that has neither
 * Web Storage nor a keychain.
 *
 * It satisfies the interface honestly: the preference holds for the life of the process
 * and is gone on restart, and reports `persists: false` so no toggle is offered.
 */
export function createMemoryThemeStore(initial: ThemePreference | null = null): ThemeStore {
  let current = initial;
  return {
    persists: false,
    async read() {
      return current;
    },
    async write(preference) {
      current = preference;
    },
  };
}

/**
 * Picks an adapter for the current platform.
 *
 * Feature-detected rather than branched on `Platform.OS` so this module stays free of
 * React Native imports — the keychain arrives as an argument, from `secure-store`,
 * which is platform-split so `expo-secure-store` never enters a non-native module graph.
 *
 * **This docblock used to promise that when the native package landed, nothing else in the
 * app would change.** It landed, and this signature grew a parameter — so the promise was
 * wrong and is corrected rather than quietly left. A comment outliving its code is a row on
 * this board, and it was found on the change that falsified it.
 */
export function createDefaultThemeStore(secureStore?: SecureStoreLike | null): ThemeStore {
  try {
    if (typeof localStorage !== 'undefined') {
      return createWebThemeStore(localStorage);
    }
  } catch {
    // Touching `localStorage` can itself throw when storage is blocked.
  }
  /**
   * Checked after Web Storage, deliberately. `expo-secure-store` exists as an import on web
   * and refuses at call time, so preferring it there would trade a working adapter for one
   * that fails on first use — and the failure would present as "the toggle forgot", which is
   * the exact symptom this change exists to remove.
   */
  if (secureStore) return createSecureStoreThemeStore(secureStore);
  return createMemoryThemeStore();
}
