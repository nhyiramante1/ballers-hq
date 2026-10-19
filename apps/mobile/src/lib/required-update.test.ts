import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkAndApplyLaunchUpdate } from './app-updates';
import { createRequiredUpdateController, REQUIRED_UPDATE_BACKOFF_MS } from './required-update';
import { createUpdateBannerController } from './update-banner';

function setup() {
  const state = { safe: true, active: true, marker: null as string | null };
  const onChange = vi.fn();
  const client = {
    isEnabled: true, updateId: 'installed',
    checkForUpdateAsync: vi.fn(async () => ({ isAvailable: true, isRollBackToEmbedded: false })),
    fetchUpdateAsync: vi.fn(async () => ({ isNew: true, isRollBackToEmbedded: false, manifest: { id: 'target' } })),
    reloadAsync: vi.fn(async () => undefined),
  };
  const attemptStore = { get: vi.fn(async () => state.marker), set: vi.fn(async (target: string) => { state.marker = target; }) };
  const banner = createUpdateBannerController({ client, attemptStore, onChange, isSafe: () => state.safe && state.active });
  const run = vi.fn(async (options: Parameters<typeof checkAndApplyLaunchUpdate>[1]) => {
    const result = await checkAndApplyLaunchUpdate(banner.client, { ...options, attemptStore });
    banner.automaticResult(result); return result;
  });
  const controller = createRequiredUpdateController({
    isActive: () => state.active, isSafe: () => state.safe,
    hasPending: banner.hasPending, hasAttempted: banner.hasAttempted,
    requireUpdate: banner.requireUpdate, restartPending: () => banner.restart(true), run,
  });
  return { state, client, banner, run, onChange, attemptStore, controller, stop() { controller.stop(); banner.stop(); } };
}

describe('required-update path using the real launch and banner controllers', () => {
  const tests: ReturnType<typeof setup>[] = [];
  const testCase = () => { const test = setup(); tests.push(test); return test; };
  const flush = () => vi.advanceTimersByTimeAsync(0);
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => { tests.splice(0).forEach(test => test.stop()); vi.useRealTimers(); vi.restoreAllMocks(); });

  it('immediately checks, downloads and reloads from safe Home, deduping concurrent and later flags', async () => {
    const t = testCase(); t.controller.signal(); t.controller.signal(); await flush();
    expect(t.run).toHaveBeenCalledOnce(); expect(t.client.checkForUpdateAsync).toHaveBeenCalledOnce();
    expect(t.client.fetchUpdateAsync).toHaveBeenCalledOnce(); expect(t.client.reloadAsync).toHaveBeenCalledOnce();
    expect(t.state.marker).toBe('target');
    t.controller.signal(); t.controller.stateChanged(); await flush();
    expect(t.client.reloadAsync).toHaveBeenCalledOnce(); expect(t.run).toHaveBeenCalledOnce();
  });
  it.each(['form', 'pending write', 'focused input', 'off Home'])('downloads while busy (%s), then automatically restarts when safe', async () => {
    const t = testCase(); t.state.safe = false; t.controller.signal(); await flush();
    expect(t.client.checkForUpdateAsync).toHaveBeenCalledOnce(); expect(t.client.fetchUpdateAsync).toHaveBeenCalledOnce();
    expect(t.onChange).toHaveBeenLastCalledWith({ status: 'ready' });
    expect(t.client.reloadAsync).not.toHaveBeenCalled(); expect(t.attemptStore.set).not.toHaveBeenCalled();
    t.controller.signal(); await flush(); expect(t.run).toHaveBeenCalledOnce();
    t.state.safe = true; t.controller.stateChanged(); await flush();
    expect(t.client.reloadAsync).toHaveBeenCalledOnce(); expect(t.state.marker).toBe('target');
  });
  it('allows the existing Restart button when safe before an automatic safety tick', async () => {
    const t = testCase(); t.state.safe = false; t.controller.signal(); await flush();
    await expect(t.banner.restart()).resolves.toBe('busy');
    t.state.safe = true; await expect(t.banner.restart()).resolves.toBe('reloading');
    t.controller.stateChanged(); await flush(); expect(t.client.reloadAsync).toHaveBeenCalledOnce();
  });
  it('does not let dismissal veto a required automatic restart', async () => {
    const t = testCase(); t.state.safe = false; t.controller.signal(); await flush();
    t.banner.dismiss(); t.state.safe = true; t.controller.stateChanged(); await flush();
    // Dismiss hides the banner, not the requirement or a future safe restart.
    expect(t.client.reloadAsync).toHaveBeenCalledOnce();
  });
  it('waits for active without discarding a flag or applying the 30-minute rule', async () => {
    const t = testCase(); t.state.active = false; t.controller.signal(); await flush(); expect(t.run).not.toHaveBeenCalled();
    t.state.active = true; t.controller.stateChanged(); await flush(); expect(t.client.reloadAsync).toHaveBeenCalledOnce();
  });
  it.each(['offline', 'current'])('backs off after %s until another flagged response, without autonomous checks', async reason => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const t = testCase();
    if (reason === 'offline') t.client.checkForUpdateAsync.mockRejectedValueOnce(new Error('offline'));
    else t.client.checkForUpdateAsync.mockResolvedValueOnce({ isAvailable: false, isRollBackToEmbedded: false });
    t.controller.signal(); await flush();
    t.controller.signal(); await flush(); expect(t.run).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(REQUIRED_UPDATE_BACKOFF_MS); t.controller.stateChanged(); await flush();
    expect(t.run).toHaveBeenCalledOnce();
    t.controller.signal(); await flush(); expect(t.run).toHaveBeenCalledTimes(2); expect(t.client.reloadAsync).toHaveBeenCalledOnce();
  });
  it('automatically applies a late download only when the pending banner becomes ready and Home is safe', async () => {
    const t = testCase(); let finish!: () => void;
    t.client.fetchUpdateAsync.mockImplementation(() => new Promise(resolve => { finish = () => resolve({ isNew: true, isRollBackToEmbedded: false, manifest: { id: 'target' } }); }));
    t.controller.signal(); await vi.advanceTimersByTimeAsync(8000);
    expect(t.onChange).toHaveBeenLastCalledWith({ status: 'downloading' });
    finish(); await flush(); expect(t.client.reloadAsync).not.toHaveBeenCalled();
    t.controller.stateChanged(); await flush(); expect(t.client.reloadAsync).toHaveBeenCalledOnce();
  });
  it('backs off when a download fails after the launch budget expired', async () => {
    const t = testCase(); let fail!: (error: Error) => void;
    t.client.fetchUpdateAsync.mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject; }));
    t.controller.signal(); await vi.advanceTimersByTimeAsync(8000); fail(new Error('lost network')); await flush();
    t.controller.stateChanged(); t.controller.signal(); await flush(); expect(t.run).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(REQUIRED_UPDATE_BACKOFF_MS); t.controller.signal(); await flush(); expect(t.run).toHaveBeenCalledTimes(2);
  });
  it('never loops on a previously attempted target, a native reload failure, or failed marker storage', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const t = testCase(); t.state.marker = 'target'; t.controller.signal(); await flush(); t.controller.stateChanged(); await flush();
    expect(t.client.reloadAsync).not.toHaveBeenCalled(); expect(t.attemptStore.set).not.toHaveBeenCalled();
    const failed = testCase(); failed.client.reloadAsync.mockRejectedValue(new Error('reload failed')); failed.controller.signal(); await flush();
    await vi.advanceTimersByTimeAsync(REQUIRED_UPDATE_BACKOFF_MS); failed.controller.signal(); failed.controller.stateChanged(); await flush();
    expect(failed.client.reloadAsync).toHaveBeenCalledOnce(); expect(failed.run).toHaveBeenCalledOnce();
    const storage = testCase(); storage.attemptStore.set.mockRejectedValue(new Error('locked')); storage.state.safe = false; storage.controller.signal(); await flush();
    storage.state.safe = true; storage.controller.stateChanged(); await flush(); storage.controller.stateChanged(); await flush();
    expect(storage.client.reloadAsync).not.toHaveBeenCalled(); expect(storage.attemptStore.set).toHaveBeenCalledOnce();
  });
  it('contains a stopped runtime and rechecks safety after async marker storage', async () => {
    const t = testCase(); t.state.safe = false; t.controller.signal(); await flush();
    t.attemptStore.set.mockImplementation(async target => { t.state.marker = target; t.state.safe = false; });
    t.state.safe = true; t.controller.stateChanged(); await flush(); expect(t.client.reloadAsync).not.toHaveBeenCalled();
    const stopped = testCase(); stopped.controller.signal(); stopped.stop(); await flush(); expect(stopped.client.reloadAsync).not.toHaveBeenCalled();
  });
});
