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

/**
 * Session-only fallback used on native until a storage package can be installed.
 *
 * It satisfies the interface honestly: the preference holds for the life of the process
 * and is gone on restart. That is why no toggle is exposed yet — a control that silently
 * forgets is worse than no control, which is the standing rule in DESIGN_DIRECTION.md.
 */
export function createMemoryThemeStore(initial: ThemePreference | null = null): ThemeStore {
  let current = initial;
  return {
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
 * React Native imports. When the native storage package lands, replace the fallback here
 * and nothing else in the app changes.
 */
export function createDefaultThemeStore(): ThemeStore {
  try {
    if (typeof localStorage !== 'undefined') {
      return createWebThemeStore(localStorage);
    }
  } catch {
    // Touching `localStorage` can itself throw when storage is blocked.
  }
  return createMemoryThemeStore();
}
