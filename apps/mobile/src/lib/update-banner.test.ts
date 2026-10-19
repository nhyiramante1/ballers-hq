import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkAndApplyLaunchUpdate } from './app-updates';
import { createUpdateBannerController, type UpdateBannerState } from './update-banner';

function setup() {
  const state = { safe: true, marker: null as string | null };
  const onChange = vi.fn<(next: UpdateBannerState) => void>();
  const client = {
    isEnabled: true, updateId: 'installed',
    checkForUpdateAsync: vi.fn(async () => ({ isAvailable: true, isRollBackToEmbedded: false })),
    fetchUpdateAsync: vi.fn(async () => ({ isNew: true, isRollBackToEmbedded: false, manifest: { id: 'latest' } })),
    reloadAsync: vi.fn(async () => undefined),
  };
  const attemptStore = { get: vi.fn(async () => state.marker), set: vi.fn(async (target: string) => { state.marker = target; }) };
  const banner = createUpdateBannerController({ client, attemptStore, onChange, isSafe: () => state.safe });
  const launch = async () => {
    const result = await checkAndApplyLaunchUpdate(banner.client, { attemptStore });
    banner.automaticResult(result);
    return result;
  };
  const holdFetch = () => {
    let finish!: () => void;
    const pending = new Promise<void>(resolve => { finish = resolve; });
    client.fetchUpdateAsync.mockImplementation(async () => {
      await pending; return { isNew: true, isRollBackToEmbedded: false, manifest: { id: 'latest' } };
    });
    return finish;
  };
  return { banner, client, attemptStore, onChange, state, launch, holdFetch };
}

describe('non-blocking deferred update banner', () => {
  const controllers: Array<ReturnType<typeof setup>['banner']> = [];
  const testCase = () => { const test = setup(); controllers.push(test.banner); return test; };
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => { controllers.splice(0).forEach(controller => controller.stop()); vi.useRealTimers(); vi.restoreAllMocks(); });

  async function readyLate(test: ReturnType<typeof setup>) {
    const finish = test.holdFetch();
    const result = test.launch();
    await vi.advanceTimersByTimeAsync(8000);
    await expect(result).resolves.toBe('deferred');
    expect(test.onChange).toHaveBeenLastCalledWith({ status: 'downloading' });
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(test.onChange).toHaveBeenLastCalledWith({ status: 'ready' });
    expect(test.client.reloadAsync).not.toHaveBeenCalled();
  }

  it('keeps the existing in-time automatic reload and leaves no deferred banner', async () => {
    const test = testCase();
    await expect(test.launch()).resolves.toBe('reloading');
    expect(test.state.marker).toBe('latest');
    expect(test.client.reloadAsync).toHaveBeenCalledOnce();
    expect(test.onChange).toHaveBeenLastCalledWith(null);
    expect(test.banner.hasPending()).toBe(true);
  });

  it('announces a late ready download, then restarts only after an explicit safe request', async () => {
    const test = testCase(); await readyLate(test);
    await expect(test.banner.restart()).resolves.toBe('reloading');
    expect(test.attemptStore.set).toHaveBeenCalledWith('latest');
    expect(test.client.reloadAsync).toHaveBeenCalledOnce();
    expect(test.onChange).toHaveBeenLastCalledWith({ status: 'restarting' });
    await expect(test.banner.restart()).resolves.toBe('ignored');
    await vi.advanceTimersByTimeAsync(8000);
    expect(test.onChange).toHaveBeenLastCalledWith({ status: 'restart_failed' });
    expect(test.client.reloadAsync).toHaveBeenCalledOnce();
  });

  it.each(['downloading', 'ready'] as const)('dismisses %s for the rest of the session, including after completion', async phase => {
    const test = testCase(); const finish = test.holdFetch(); const result = test.launch();
    await vi.advanceTimersByTimeAsync(8000);
    if (phase === 'ready') { finish(); await vi.advanceTimersByTimeAsync(0); }
    test.banner.dismiss();
    expect(test.banner.hasPending()).toBe(true);
    finish(); await vi.advanceTimersByTimeAsync(0);
    await expect(result).resolves.toBe('deferred');
    expect(test.onChange).toHaveBeenLastCalledWith(null);
    await expect(test.banner.restart()).resolves.toBe('ignored');
    expect(test.banner.hasPending()).toBe(true);
    expect(test.client.reloadAsync).not.toHaveBeenCalled();
  });

  it('clears a late fetch failure without an unhandled rejection and allows a fresh launch to retry', async () => {
    const test = testCase();
    let fail!: (error: Error) => void;
    test.client.fetchUpdateAsync.mockImplementation(() => new Promise((_resolve, reject) => { fail = reject; }));
    const result = test.launch(); await vi.advanceTimersByTimeAsync(8000);
    await expect(result).resolves.toBe('deferred');
    fail(new Error('download failed')); await vi.advanceTimersByTimeAsync(0);
    expect(test.onChange).toHaveBeenLastCalledWith(null);
    expect(test.banner.hasPending()).toBe(false);
    const retry = testCase();
    await expect(retry.launch()).resolves.toBe('reloading');
  });

  it('does not interrupt a form, focused input, background state or pending write', async () => {
    const test = testCase(); await readyLate(test); test.state.safe = false;
    await expect(test.banner.restart()).resolves.toBe('busy');
    expect(test.attemptStore.get).not.toHaveBeenCalled();
    expect(test.client.reloadAsync).not.toHaveBeenCalled();
    expect(test.onChange).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'ready', note: expect.any(String) }));
    test.state.safe = true;
    await expect(test.banner.restart()).resolves.toBe('reloading');
  });

  it('rechecks safety after the marker write and never retries a failed target', async () => {
    const test = testCase(); await readyLate(test);
    test.attemptStore.set.mockImplementation(async target => { test.state.marker = target; test.state.safe = false; });
    await expect(test.banner.restart()).resolves.toBe('failed');
    expect(test.client.reloadAsync).not.toHaveBeenCalled();
    test.state.safe = true;
    await expect(test.banner.restart()).resolves.toBe('ignored');
    const retry = testCase(); await readyLate(retry); retry.state.marker = 'latest';
    await expect(retry.banner.restart()).resolves.toBe('failed');
    expect(retry.client.reloadAsync).not.toHaveBeenCalled();
  });

  it('expires a hung marker read and prevents a late native reload', async () => {
    const test = testCase(); await readyLate(test);
    let finish!: (value: string | null) => void;
    test.attemptStore.get.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const result = test.banner.restart(); await vi.advanceTimersByTimeAsync(8000);
    await expect(result).resolves.toBe('failed');
    finish(null); await vi.advanceTimersByTimeAsync(0);
    expect(test.attemptStore.set).not.toHaveBeenCalled();
    expect(test.client.reloadAsync).not.toHaveBeenCalled();
  });

  it('uses the same persistent marker for an explicit rollback to embedded', async () => {
    const test = testCase();
    test.client.fetchUpdateAsync.mockResolvedValue({ isNew: false, isRollBackToEmbedded: true, manifest: { id: 'unused' } });
    await test.banner.client.fetchUpdateAsync();
    await expect(test.banner.restart()).resolves.toBe('reloading');
    expect(test.attemptStore.set).toHaveBeenCalledWith('embedded:installed');
    expect(test.client.reloadAsync).toHaveBeenCalledOnce();
  });

  it('contains an explicit native reload failure without exposing a retry loop', async () => {
    const test = testCase(); await readyLate(test);
    test.client.reloadAsync.mockRejectedValue(new Error('native reload unavailable'));
    await expect(test.banner.restart()).resolves.toBe('failed');
    expect(test.onChange).toHaveBeenLastCalledWith({ status: 'restart_failed' });
    await expect(test.banner.restart()).resolves.toBe('ignored');
    expect(test.client.reloadAsync).toHaveBeenCalledOnce();
  });

  it('clears the banner on automatic reload failure and suppresses repeated automatic work', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const test = testCase(); test.client.reloadAsync.mockRejectedValue(new Error('reload failed'));
    await expect(test.launch()).resolves.toBe('failed');
    expect(test.onChange).toHaveBeenLastCalledWith(null);
    expect(test.banner.hasPending()).toBe(true);
  });

  it('ignores stale fetch completion after unmount', async () => {
    const test = testCase(); const finish = test.holdFetch(); const result = test.launch();
    await vi.advanceTimersByTimeAsync(8000); test.banner.stop(); test.onChange.mockClear();
    finish(); await vi.advanceTimersByTimeAsync(0); await result;
    expect(test.onChange).not.toHaveBeenCalled();
    expect(test.client.reloadAsync).not.toHaveBeenCalled();
  });
});
