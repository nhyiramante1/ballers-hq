import { AccessibilityInfo, Animated, Platform } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AlertDialog } from './alert-dialog';

const runtime = vi.hoisted(() => ({
  effects: [] as Array<() => void | (() => void)>,
  refs: [] as Array<{ current: unknown }>,
  ready: false,
  setReady: vi.fn(),
}));
vi.mock('expo-symbols', () => ({ SymbolView: () => null }));
vi.mock('react', async importOriginal => ({
  ...await importOriginal<typeof import('react')>(),
  useEffect: (effect: () => void | (() => void)) => { runtime.effects.push(effect); },
  useRef: (value: unknown) => { const ref = { current: value }; runtime.refs.push(ref); return ref; },
  useState: () => [runtime.ready, runtime.setReady],
  useId: () => 'dialog-title',
  useCallback: (callback: unknown) => callback,
}));
vi.mock('react-native', async importOriginal => ({
  ...await importOriginal<typeof import('react-native')>(),
  useWindowDimensions: () => ({ width: 393, height: 852 }),
}));

beforeEach(() => {
  vi.useFakeTimers();
  runtime.effects = []; runtime.refs = []; runtime.ready = false; runtime.setReady.mockClear();
  vi.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: vi.fn() } as unknown as ReturnType<typeof AccessibilityInfo.addEventListener>);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('dialog entrance lifecycle', () => {
  it.each([true, false])('uses the system Reduce Motion value (%s)', async reduced => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduced);
    const start = vi.fn();
    const timing = vi.spyOn(Animated, 'timing').mockReturnValue({ start, stop: vi.fn(), reset: vi.fn() });
    AlertDialog({ title: 'Confirm?' });
    const cleanup = runtime.effects[0]();
    await Promise.resolve();
    expect(runtime.setReady).toHaveBeenCalledWith(true);
    expect(timing).toHaveBeenCalledTimes(reduced ? 0 : 1);
    if (!reduced) {
      expect(timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ duration: 180 }));
      expect(start).toHaveBeenCalledOnce();
    }
    cleanup?.();
  });

  it('reveals statically after a failed or stalled query and ignores a late preference', async () => {
    let resolve!: (value: boolean) => void;
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(new Promise(done => { resolve = done; }));
    const timing = vi.spyOn(Animated, 'timing');
    AlertDialog({ title: 'Confirm?' });
    const cleanup = runtime.effects[0]();
    vi.advanceTimersByTime(149); expect(runtime.setReady).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1); expect(runtime.setReady).toHaveBeenCalledWith(true);
    resolve(false); await Promise.resolve(); expect(timing).not.toHaveBeenCalled();
    cleanup?.();
    runtime.effects = [];
    vi.mocked(AccessibilityInfo.isReduceMotionEnabled).mockRejectedValue(new Error('Unavailable'));
    AlertDialog({ title: 'Confirm?' });
    const failedCleanup = runtime.effects[0]();
    await Promise.resolve(); expect(timing).not.toHaveBeenCalled();
    failedCleanup?.();
  });

  it('stops an in-flight fade when Reduce Motion is enabled and removes its listener', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const stop = vi.fn(); const remove = vi.fn();
    vi.spyOn(Animated, 'timing').mockReturnValue({ start: vi.fn(), stop, reset: vi.fn() });
    vi.mocked(AccessibilityInfo.addEventListener).mockReturnValue({ remove } as unknown as ReturnType<typeof AccessibilityInfo.addEventListener>);
    AlertDialog({ title: 'Confirm?' });
    const cleanup = runtime.effects[0](); await Promise.resolve();
    const listener = vi.mocked(AccessibilityInfo.addEventListener).mock.calls[0][1] as unknown as (value: boolean) => void;
    listener(true); expect(stop).toHaveBeenCalledOnce();
    cleanup?.(); expect(remove).toHaveBeenCalledOnce();
  });

  it('ignores a query that resolves after unmount', async () => {
    let resolve!: (value: boolean) => void;
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(new Promise(done => { resolve = done; }));
    AlertDialog({ title: 'Confirm?' });
    const cleanup = runtime.effects[0](); cleanup?.();
    resolve(false); await Promise.resolve(); vi.runAllTimers();
    expect(runtime.setReady).not.toHaveBeenCalled();
  });

  it('focuses the web title only after the modal is shown and ready', () => {
    const focus = vi.fn(); const cancel = vi.fn();
    vi.stubGlobal('requestAnimationFrame', (callback: () => void) => { callback(); return 1; });
    vi.stubGlobal('cancelAnimationFrame', cancel);
    expect(Platform.OS).toBe('web');
    AlertDialog({ title: 'Confirm?' }); runtime.refs[0].current = { focus };
    runtime.effects[1](); expect(focus).not.toHaveBeenCalled();
    runtime.effects = []; runtime.refs = []; runtime.ready = true;
    AlertDialog({ title: 'Confirm?' }); runtime.refs[0].current = { focus };
    const cleanup = runtime.effects[1](); expect(focus).toHaveBeenCalledOnce();
    cleanup?.(); expect(cancel).toHaveBeenCalledWith(1);
  });
});
