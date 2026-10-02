import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

/**
 * **One launch screen — owner, 2026-10-02: "some sort of flashing … changing between different
 * screens that load".**
 *
 * A cold open used to show four loaders back to back, each for a fraction of a second: the iOS
 * splash, "Loading…" (the EAS update check), "Opening Ballers HQ…" (the session check) and
 * "Loading matches…" (Home), each with its own label and position. The native splash now stays up
 * while any of them would be on screen and comes down once, onto a settled screen.
 *
 * The rule is a count, not a list of screens: every `LoadingBall` holds the splash while it is
 * mounted during launch. When nothing has held it for `settleMs` (which bridges the frame between
 * one loader unmounting and the next mounting) the splash hides. `capMs` hides it whatever happens,
 * so a stuck request can never leave somebody looking at a logo. After the first release every
 * hold is a no-op: later loaders draw normally.
 */
export type LaunchSplashDeps = {
  hide: () => Promise<unknown> | void;
  setTimer: (callback: () => void, ms: number) => unknown;
  clearTimer: (timer: unknown) => void;
};

export function createLaunchSplash(
  deps: LaunchSplashDeps,
  { settleMs = 150, capMs = 5000 }: { settleMs?: number; capMs?: number } = {},
) {
  let holds = 0;
  let released = false;
  let settleTimer: unknown = null;

  const cancelSettle = () => {
    if (settleTimer !== null) deps.clearTimer(settleTimer);
    settleTimer = null;
  };
  const release = () => {
    if (released) return;
    released = true;
    cancelSettle();
    deps.clearTimer(capTimer);
    void Promise.resolve(deps.hide()).catch(() => undefined);
  };
  const scheduleSettle = () => {
    if (released) return;
    cancelSettle();
    settleTimer = deps.setTimer(() => {
      settleTimer = null;
      if (holds === 0) release();
    }, settleMs);
  };
  const capTimer = deps.setTimer(release, capMs);

  return {
    /** The app's root has mounted: if nothing is loading, the splash may settle. */
    start() {
      if (holds === 0) scheduleSettle();
    },
    /** Keeps the splash up until the returned function runs. A no-op once released. */
    hold(): () => void {
      if (released) return () => undefined;
      holds += 1;
      cancelSettle();
      let done = false;
      return () => {
        if (done) return;
        done = true;
        holds -= 1;
        if (holds === 0) scheduleSettle();
      };
    },
    release,
    isReleased: () => released,
  };
}

// Before the first frame: without this the native splash hides itself on the first render, which
// is exactly the first of the four screens. Web's implementation is a no-op.
void SplashScreen.preventAutoHideAsync().catch(() => undefined);
SplashScreen.setOptions({ fade: true, duration: 200 });

export const launchSplash = createLaunchSplash({
  hide: () => SplashScreen.hideAsync(),
  setTimer: (callback, ms) => setTimeout(callback, ms),
  clearTimer: (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>),
});

/** Holds the launch splash while `active` and mounted. */
export function useLaunchHold(active = true): void {
  useEffect(() => (active ? launchSplash.hold() : undefined), [active]);
}
