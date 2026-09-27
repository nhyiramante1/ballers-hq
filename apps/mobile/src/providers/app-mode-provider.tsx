import type { AppMode } from '@campus-ball/shared/contract';
import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';

import { useMatchApi } from '@/hooks/use-match-api';

type AppModeValue = {
  /** Which set of tabs the app shows. `playing` until the server says otherwise. */
  appMode: AppMode;
  /** Called with the server's answer after a save or a profile read — never optimistically. */
  setAppMode: (mode: AppMode) => void;
};

const AppModeContext = createContext<AppModeValue>({ appMode: 'playing', setAppMode: () => undefined });

/**
 * **The mode the tabs follow — owner, 2026-09-26: one account, both roles, separate screens.**
 *
 * The account's `appMode` is the server's; this only holds the last answer the app heard so the tab
 * bar can swap without every tab fetching the profile. It is read once when the API is ready and then
 * kept current by the places that already read or change the profile — the setup redirect on every
 * route change, the role choice, and Account → Mode — so no extra request is spent on it.
 *
 * **`playing` is the safe default.** It is the app every build before 20 shows, so a failed read
 * shows somebody the app they already know rather than an organiser's empty one.
 */
export function AppModeProvider({ children }: PropsWithChildren) {
  const api = useMatchApi();
  const [appMode, setAppMode] = useState<AppMode>('playing');

  useEffect(() => {
    let active = true;
    api.me()
      .then((profile) => { if (active) setAppMode(profile.appMode ?? 'playing'); })
      .catch(() => {
        // Signed out or offline: keep the playing tabs; the landing screens explain the failure.
      });
    return () => { active = false; };
  }, [api]);

  const value = useMemo(() => ({ appMode, setAppMode }), [appMode]);
  return <AppModeContext.Provider value={value}>{children}</AppModeContext.Provider>;
}

export function useAppMode(): AppModeValue {
  return useContext(AppModeContext);
}
