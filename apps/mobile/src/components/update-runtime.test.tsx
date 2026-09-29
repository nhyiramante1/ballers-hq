import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const controls = vi.hoisted(() => ({
  enabled: true,
  result: 'reloading' as 'reloading' | 'current' | 'failed' | 'deferred',
  setReady: vi.fn(),
}));

vi.mock('expo-updates', () => ({
  get isEnabled() { return controls.enabled; },
}));
vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  return {
    ...actual,
    useEffect: ((effect: () => void | (() => void)) => { effect(); }) as typeof actual.useEffect,
    useState: ((<Value,>(initial: Value) => [initial, controls.setReady]) as unknown) as typeof actual.useState,
  };
});
vi.mock('@/components/ui/loading-ball', () => ({ LoadingBall: 'loading-ball' }));
vi.mock('@/hooks/use-theme', () => ({ useTheme: () => ({ background: '#101713' }) }));
vi.mock('@/lib/app-updates', () => ({
  LAUNCH_UPDATE_BUDGET_MS: 1500,
  checkAndApplyLaunchUpdate: vi.fn(async () => controls.result),
}));

import { LaunchUpdateGate } from './update-runtime';

describe('LaunchUpdateGate', () => {
  beforeEach(() => {
    controls.enabled = true;
    controls.result = 'reloading';
    controls.setReady.mockClear();
    vi.useFakeTimers();
  });

  afterEach(() => vi.useRealTimers());

  it('releases after five seconds when reload resolves without replacing the runtime', async () => {
    LaunchUpdateGate({ children: 'APP' });
    await Promise.resolve();

    await vi.advanceTimersByTimeAsync(4999);
    expect(controls.setReady).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(controls.setReady).toHaveBeenCalledWith(true);
  });

  it('releases immediately after a contained check failure', async () => {
    controls.result = 'failed';
    LaunchUpdateGate({ children: 'APP' });
    await Promise.resolve();

    expect(controls.setReady).toHaveBeenCalledWith(true);
  });

  it('does not run the launch hold when updates are disabled', () => {
    controls.enabled = false;

    expect(LaunchUpdateGate({ children: 'APP' })).toBe('APP');
  });
});
