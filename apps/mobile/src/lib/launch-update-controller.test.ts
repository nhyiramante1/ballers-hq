import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type LaunchUpdateResult } from './app-updates';
import { createLaunchUpdateController, FOREGROUND_UPDATE_INTERVAL_MS, safeForegroundUpdate, updatesAllowed } from './launch-update-controller';

function setup() {
  const state = { active: true, safe: true };
  const onPhase = vi.fn();
  const run = vi.fn(async (_options: { budgetMs: number; canReload: () => boolean; onDownloading: () => void }): Promise<LaunchUpdateResult> => 'current');
  const controller = createLaunchUpdateController({
    enabled: true, isActive: () => state.active, foregroundAllowed: () => state.safe, onPhase, run,
  });
  const background = () => { state.active = false; controller.appState('background'); };
  const foreground = () => { state.active = true; controller.appState('active'); };
  return { controller, state, onPhase, run, background, foreground };
}

describe('launch and foreground update decisions', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it.each([
    ['web', false, true, 'production'], ['ios', true, true, 'production'],
    ['ios', false, false, 'production'], ['ios', false, true, null],
  ] as const)('skips unsupported environment %s/%s/%s/%s', (platform, dev, enabled, channel) => {
    expect(updatesAllowed(platform, dev, enabled, channel)).toBe(false);
  });

  it('allows channel-bound production native runtimes only', () => {
    expect(updatesAllowed('ios', false, true, 'production')).toBe(true);
    expect(updatesAllowed('android', false, true, 'preview')).toBe(true);
    expect(safeForegroundUpdate('/', false, false)).toBe(true);
    expect(safeForegroundUpdate('/match/123', false, false)).toBe(false);
    expect(safeForegroundUpdate('/', true, false)).toBe(false);
    expect(safeForegroundUpdate('/', false, true)).toBe(false);
  });

  it('bounds the entire hold, including a resolved reload, to eight seconds', async () => {
    const test = setup();
    test.run.mockImplementation(async options => { options.onDownloading(); return 'reloading'; });
    test.controller.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(test.onPhase).toHaveBeenLastCalledWith('downloading');
    await vi.advanceTimersByTimeAsync(7999);
    expect(test.onPhase).not.toHaveBeenCalledWith('ready');
    await vi.advanceTimersByTimeAsync(1);
    expect(test.onPhase).toHaveBeenLastCalledWith('ready');
    expect(test.run.mock.calls[0][0].canReload()).toBe(false);
  });

  it.each(['offline', 'failed', 'current', 'deferred'] as const)('opens immediately for %s', async result => {
    const test = setup();
    test.run.mockResolvedValue(result);
    test.controller.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(test.onPhase).toHaveBeenLastCalledWith('ready');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('opens after eight seconds even when native work never settles', async () => {
    const test = setup();
    test.run.mockReturnValue(new Promise(() => undefined));
    test.controller.start();
    await vi.advanceTimersByTimeAsync(8000);
    expect(test.onPhase).toHaveBeenLastCalledWith('ready');
    expect(test.run.mock.calls[0][0].canReload()).toBe(false);
    test.run.mock.calls[0][0].onDownloading();
    expect(test.onPhase).toHaveBeenLastCalledWith('ready');
  });

  it('checks after a long idle foreground but not a short one', async () => {
    const test = setup();
    test.controller.start();
    await vi.advanceTimersByTimeAsync(0);
    test.background();
    expect(test.onPhase).toHaveBeenLastCalledWith('covered');
    await vi.advanceTimersByTimeAsync(FOREGROUND_UPDATE_INTERVAL_MS - 1);
    test.foreground();
    expect(test.run).toHaveBeenCalledTimes(1);
    test.background();
    await vi.advanceTimersByTimeAsync(FOREGROUND_UPDATE_INTERVAL_MS);
    test.foreground();
    expect(test.onPhase).toHaveBeenLastCalledWith('checking');
    await vi.advanceTimersByTimeAsync(0);
    expect(test.run).toHaveBeenCalledTimes(2);
  });

  it('does not cover or reload an active form or a session with user interactions', async () => {
    const test = setup();
    test.controller.start();
    await vi.advanceTimersByTimeAsync(0);
    test.state.safe = false;
    test.background();
    expect(test.onPhase).toHaveBeenLastCalledWith('ready');
    await vi.advanceTimersByTimeAsync(FOREGROUND_UPDATE_INTERVAL_MS);
    test.foreground();
    await vi.advanceTimersByTimeAsync(0);
    expect(test.run).toHaveBeenCalledTimes(1);
  });

  it('rechecks action safety before reload during a foreground download', async () => {
    const test = setup();
    test.controller.start();
    await vi.advanceTimersByTimeAsync(0);
    test.background();
    await vi.advanceTimersByTimeAsync(FOREGROUND_UPDATE_INTERVAL_MS);
    test.run.mockReturnValue(new Promise(() => undefined));
    test.foreground();
    await vi.advanceTimersByTimeAsync(0);
    const options = test.run.mock.calls[1][0];
    expect(options.canReload()).toBe(true);
    test.state.safe = false;
    expect(options.canReload()).toBe(false);
  });

  it('cancels stale work when backgrounded or unmounted, including StrictMode restarts', async () => {
    const test = setup();
    test.run.mockReturnValue(new Promise(() => undefined));
    test.controller.start();
    await vi.advanceTimersByTimeAsync(0);
    const first = test.run.mock.calls[0][0];
    test.controller.stop();
    test.controller.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(first.canReload()).toBe(false);
    const second = test.run.mock.calls[1][0];
    test.background();
    expect(second.canReload()).toBe(false);
    test.controller.stop();
    expect(vi.getTimerCount()).toBe(0);
  });
});
