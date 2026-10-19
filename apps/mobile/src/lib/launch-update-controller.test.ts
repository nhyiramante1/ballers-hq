import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { checkAndApplyLaunchUpdate, type LaunchUpdateResult } from './app-updates';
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

  it.each(['unknown', 'inactive', null])('checks on first activation after cold AppState %s, without a 30-minute wait', async initial => {
    let nativeState: string | null = initial;
    const onPhase = vi.fn();
    const client = {
      isEnabled: true,
      checkForUpdateAsync: vi.fn(async () => ({ isAvailable: false, isRollBackToEmbedded: false })),
      fetchUpdateAsync: vi.fn(async () => ({ isNew: false, isRollBackToEmbedded: false })),
      reloadAsync: vi.fn(async () => undefined),
    };
    const controller = createLaunchUpdateController({ enabled: true, isActive: () => nativeState === 'active',
      foregroundAllowed: () => false, onPhase, run: options => checkAndApplyLaunchUpdate(client, options) });
    controller.start();
    await vi.advanceTimersByTimeAsync(100);
    expect(onPhase).not.toHaveBeenCalledWith('ready');
    nativeState = 'inactive'; controller.appState('inactive');
    nativeState = 'active'; controller.appState('active');
    controller.appState('active');
    await vi.advanceTimersByTimeAsync(0);
    expect(client.checkForUpdateAsync).toHaveBeenCalledOnce();
    expect(onPhase).toHaveBeenLastCalledWith('ready');
    controller.stop();
  });

  it('shares the original eight-second deadline with activation rather than restarting the hold', async () => {
    const test = setup();
    test.state.active = false;
    test.run.mockReturnValue(new Promise(() => undefined));
    test.controller.start();
    await vi.advanceTimersByTimeAsync(7000);
    test.foreground();
    await vi.advanceTimersByTimeAsync(0);
    expect(test.run.mock.calls[0]?.[0].budgetMs).toBe(1000);
    await vi.advanceTimersByTimeAsync(1000);
    expect(test.onPhase).toHaveBeenLastCalledWith('ready');
    expect(test.run.mock.calls[0][0].canReload()).toBe(false);
    test.controller.stop();
  });

  it('still checks after activation exceeds the hold budget, without blocking or reloading an active screen', async () => {
    const state = { active: false };
    const onPhase = vi.fn();
    const set = vi.fn(async () => undefined);
    const client = {
      isEnabled: true, updateId: 'installed',
      checkForUpdateAsync: vi.fn(async () => ({ isAvailable: true, isRollBackToEmbedded: false })),
      fetchUpdateAsync: vi.fn(async () => ({ isNew: true, isRollBackToEmbedded: false, manifest: { id: 'new' } })),
      reloadAsync: vi.fn(async () => undefined),
    };
    const controller = createLaunchUpdateController({ enabled: true, isActive: () => state.active,
      foregroundAllowed: () => false, onPhase,
      run: options => checkAndApplyLaunchUpdate(client, { ...options, attemptStore: { get: async () => null, set } }) });
    controller.start();
    await vi.advanceTimersByTimeAsync(8000);
    expect(onPhase).toHaveBeenLastCalledWith('ready');
    expect(client.checkForUpdateAsync).not.toHaveBeenCalled();
    onPhase.mockClear();
    state.active = true; controller.appState('active');
    await vi.advanceTimersByTimeAsync(0);
    expect(client.checkForUpdateAsync).toHaveBeenCalledOnce();
    expect(client.fetchUpdateAsync).toHaveBeenCalledOnce();
    expect(client.reloadAsync).not.toHaveBeenCalled();
    expect(set).not.toHaveBeenCalled();
    expect(onPhase).not.toHaveBeenCalledWith('checking');
    expect(onPhase).not.toHaveBeenCalledWith('downloading');
    controller.stop();
  });

  it('cancels the activation wait on unmount and ignores events before start', async () => {
    const test = setup();
    test.controller.appState('active');
    expect(test.run).not.toHaveBeenCalled();
    test.state.active = false;
    test.controller.start();
    test.controller.stop();
    test.foreground();
    await vi.advanceTimersByTimeAsync(8000);
    expect(test.run).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not consume the initial check when activation flips inactive before native work starts', async () => {
    const test = setup();
    test.state.active = false; test.controller.start();
    test.foreground();
    test.state.active = false; test.controller.appState('inactive');
    await vi.advanceTimersByTimeAsync(0);
    expect(test.run).not.toHaveBeenCalled();
    expect(test.onPhase).not.toHaveBeenCalledWith('ready');
    test.foreground();
    await vi.advanceTimersByTimeAsync(0);
    expect(test.run).toHaveBeenCalledOnce();
    test.controller.stop();
  });

  it.each([
    ['web', false, true], ['ios', true, true], ['ios', false, false],
  ] as const)('skips unsupported environment %s/%s/%s', (platform, dev, enabled) => {
    expect(updatesAllowed(platform, dev, enabled)).toBe(false);
  });

  it('uses native update enablement rather than optional channel metadata', () => {
    expect(updatesAllowed('ios', false, true)).toBe(true);
    expect(updatesAllowed('android', false, true)).toBe(true);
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
