import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { nativeThemeStorage } from '@/lib/theme-secure-store';
import {
  createDefaultThemeStore,
  resolveThemeMode,
  type ThemeMode,
  type ThemePreference,
  type ThemeStore,
} from '@/lib/theme-store';

/**
 * Holds the user's theme preference and resolves it against the OS setting.
 *
 * Named `ThemePreference…` rather than `ThemeProvider` because `expo-router` already
 * exports a `ThemeProvider` (React Navigation's), and `_layout.tsx` mounts both.
 *
 * **The toggle is reachable on device as of CV-51.** Native now persists through
 * `expo-secure-store`, which was already installed for the auth session, so `persists` is
 * true and `ThemeToggle` renders. Before this it fell back to a session-only store and the
 * control hid itself — correctly, per DESIGN_DIRECTION's rule that a control which silently
 * forgets is worse than no control, which is why light mode was built, persisted on web, and
 * unreachable on a phone.
 *
 * **The keychain arrives through `theme-secure-store`, which is platform-split.** Importing
 * `expo-secure-store` here directly broke test *collection* for every file that transitively
 * reached it — the package references `__DEV__`, which a node runner does not define — and a
 * file that does not run reports as coverage. Metro takes the `.native` half on device;
 * everything else takes the stub. `theme-store.ts` stays free of React Native imports either
 * way, which is what keeps its rules testable without a renderer.
 */

type ThemePreferenceValue = {
  /** What the user chose. `system` defers to the OS. */
  preference: ThemePreference;
  /** What should actually render right now. */
  mode: ThemeMode;
  /** False until the stored preference has been read; lets the toggle avoid flicker. */
  ready: boolean;
  /** Whether a choice survives a restart. The toggle hides itself when this is false. */
  persists: boolean;
  setPreference: (preference: ThemePreference) => void;
};

/**
 * The default keeps today's behaviour exactly: dark, regardless of the OS.
 *
 * Defaulting to `system` instead would silently flip every light-mode phone to the light
 * palette — a visible product change nobody approved. Changing this default is a design
 * decision, not an implementation detail.
 */
const DEFAULT_PREFERENCE: ThemePreference = 'dark';

const ThemePreferenceContext = createContext<ThemePreferenceValue>({
  preference: DEFAULT_PREFERENCE,
  mode: DEFAULT_PREFERENCE,
  ready: false,
  persists: false,
  setPreference: () => {},
});

export function ThemePreferenceProvider({
  children,
  store,
}: PropsWithChildren<{ store?: ThemeStore }>) {
  // One store per mount. Held in a ref so a re-render never swaps the adapter underneath
  // an in-flight read.
  const storeRef = useRef<ThemeStore | null>(null);
  storeRef.current ??= store ?? createDefaultThemeStore(nativeThemeStorage());

  const [preference, setPreferenceState] = useState<ThemePreference>(DEFAULT_PREFERENCE);
  const [ready, setReady] = useState(false);
  const systemScheme = useColorScheme();

  useEffect(() => {
    let cancelled = false;
    const activeStore = storeRef.current;
    if (!activeStore) return;

    void activeStore
      .read()
      .then((stored) => {
        if (cancelled) return;
        if (stored) setPreferenceState(stored);
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const setPreference = useCallback((next: ThemePreference) => {
    // Applied immediately; persistence is best-effort and must never block the UI.
    setPreferenceState(next);
    void storeRef.current?.write(next);
  }, []);

  const mode = resolveThemeMode(
    preference,
    systemScheme === 'light' ? 'light' : systemScheme === 'dark' ? 'dark' : null,
  );

  /**
   * Mirror the resolved mode onto the document element, for web only.
   *
   * CN-1 shipped the palette but left `html`/`body`/`#root` painted from a fixed dark
   * token, and flagged that as the thing to fix "as part of the toggle, not before,
   * since it needs a decision about how the document background follows the theme".
   * This is that decision: the document follows the *resolved* mode, not
   * `prefers-color-scheme`.
   *
   * That distinction is the whole point of the preference. Keying the canvas off the
   * media query would leave a light-mode phone with a light page behind a dark app the
   * moment someone chose dark explicitly — the app column and the space beside it
   * disagreeing, which is exactly the seam CN-1 described.
   *
   * `colorScheme` is set alongside so form controls and scrollbars follow too.
   */
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.theme = mode;
    document.documentElement.style.colorScheme = mode;
  }, [mode]);

  const value = useMemo<ThemePreferenceValue>(
    () => ({
      preference,
      mode,
      ready,
      persists: storeRef.current?.persists ?? false,
      setPreference,
    }),
    [preference, mode, ready, setPreference],
  );

  return <ThemePreferenceContext.Provider value={value}>{children}</ThemePreferenceContext.Provider>;
}

/**
 * Preference controls read this. Screens that only need colours use `useTheme` instead.
 *
 * Returns the dark default rather than throwing when no provider is mounted, so dev
 * routes and tests rendering a component in isolation still work.
 */
export function useThemePreference(): ThemePreferenceValue {
  return useContext(ThemePreferenceContext);
}
