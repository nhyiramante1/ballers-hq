import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: vi.fn(async () => true),
  setOptions: vi.fn(),
  hideAsync: vi.fn(async () => undefined),
}));

const { createLaunchSplash } = await import('./launch-splash');

function harness() {
  vi.useFakeTimers();
  const hide = vi.fn();
  const splash = createLaunchSplash({
    hide,
    setTimer: (callback, ms) => setTimeout(callback, ms),
    clearTimer: (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>),
  }, { settleMs: 150, capMs: 5000 });
  return { hide, splash };
}

/** One launch screen (owner, 2026-10-02): the splash covers every launch loader, then hides once. */
describe('launch splash', () => {
  it('stays up across back-to-back loaders and hides once the last one has settled', () => {
    const { hide, splash } = harness();
    splash.start();
    const updateCheck = splash.hold();
    vi.advanceTimersByTime(1000);
    // The next loader mounts in the same commit the previous one unmounts.
    updateCheck();
    const sessionCheck = splash.hold();
    vi.advanceTimersByTime(400);
    sessionCheck();
    vi.advanceTimersByTime(100);
    const home = splash.hold();
    vi.advanceTimersByTime(800);
    expect(hide).not.toHaveBeenCalled();
    home();
    vi.advanceTimersByTime(149);
    expect(hide).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(hide).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('hides at the cap even if a loader never finishes', () => {
    const { hide, splash } = harness();
    splash.hold();
    vi.advanceTimersByTime(4999);
    expect(hide).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(hide).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('hides promptly when nothing is loading, and ignores loaders after release', () => {
    const { hide, splash } = harness();
    splash.start();
    vi.advanceTimersByTime(150);
    expect(hide).toHaveBeenCalledTimes(1);
    const later = splash.hold();
    later();
    vi.advanceTimersByTime(10_000);
    expect(hide).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('counts a release callback once even if it is called twice', () => {
    const { hide, splash } = harness();
    const a = splash.hold();
    const b = splash.hold();
    a(); a();
    vi.advanceTimersByTime(300);
    expect(hide).not.toHaveBeenCalled();
    b();
    vi.advanceTimersByTime(150);
    expect(hide).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});
