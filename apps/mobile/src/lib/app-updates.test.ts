import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  checkAndApplyLaunchUpdate,
  type LaunchUpdateClient,
} from './app-updates';

function client(overrides: Partial<LaunchUpdateClient> = {}) {
  return {
    isEnabled: true,
    checkForUpdateAsync: vi.fn(async () => ({ isAvailable: false, isRollBackToEmbedded: false })),
    fetchUpdateAsync: vi.fn(async () => ({ isNew: true, isRollBackToEmbedded: false })),
    reloadAsync: vi.fn(async () => undefined),
    ...overrides,
  } satisfies LaunchUpdateClient;
}

describe('bounded production update safety', () => {
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  const available = () => ({
    ...client(),
    updateId: 'old',
    reloadAsync: vi.fn(async () => undefined),
    checkForUpdateAsync: vi.fn(async () => ({ isAvailable: true, isRollBackToEmbedded: false })),
    fetchUpdateAsync: vi.fn(async () => ({ isNew: true, isRollBackToEmbedded: false, manifest: { id: 'new' } })),
  });

  it('skips the service entirely when offline', async () => {
    const updates = available();
    await expect(checkAndApplyLaunchUpdate(updates, { isOnline: async () => false })).resolves.toBe('offline');
    expect(updates.checkForUpdateAsync).not.toHaveBeenCalled();
  });

  it.each(['network', 'check', 'fetch', 'storage'] as const)('times out a hung %s without any late reload', async phase => {
    vi.useFakeTimers();
    let finish: () => void = () => undefined;
    const held = new Promise<void>(resolve => { finish = resolve; });
    const updates = available();
    const check = updates.checkForUpdateAsync;
    const fetch = updates.fetchUpdateAsync;
    if (phase === 'check') updates.checkForUpdateAsync = vi.fn(async () => { await held; return check(); });
    if (phase === 'fetch') updates.fetchUpdateAsync = vi.fn(async () => { await held; return fetch(); });
    const download = vi.fn();
    const set = vi.fn(async () => undefined);
    const result = checkAndApplyLaunchUpdate(updates, {
      isOnline: async () => { if (phase === 'network') await held; return true; },
      onDownloading: download,
      attemptStore: { get: async () => { if (phase === 'storage') await held; return null; }, set },
    });
    await vi.advanceTimersByTimeAsync(8000);
    await expect(result).resolves.toBe('deferred');
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(updates.reloadAsync).not.toHaveBeenCalled();
    expect(set).not.toHaveBeenCalled();
    if (phase === 'network' || phase === 'check') expect(download).not.toHaveBeenCalled();
  });

  it('announces downloading before fetching and persists the target before reload', async () => {
    const updates = available();
    const calls: string[] = [];
    updates.fetchUpdateAsync.mockImplementation(async () => {
      calls.push('fetch'); return { isNew: true, isRollBackToEmbedded: false, manifest: { id: 'new' } };
    });
    updates.reloadAsync.mockImplementation(async () => { calls.push('reload'); });
    await expect(checkAndApplyLaunchUpdate(updates, {
      onDownloading: () => { calls.push('downloading'); },
      attemptStore: { get: async () => null, set: async target => { calls.push(`store:${target}`); } },
    })).resolves.toBe('reloading');
    expect(calls).toEqual(['downloading', 'fetch', 'store:new', 'reload']);
  });

  it('does not repeatedly reload a failing target across JS restarts', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    let stored: string | null = null;
    const attemptStore = { get: async () => stored, set: async (target: string) => { stored = target; } };
    const first = available();
    first.reloadAsync.mockRejectedValue(new Error('native reload failed'));
    await expect(checkAndApplyLaunchUpdate(first, { attemptStore })).resolves.toBe('failed');
    const restarted = available();
    await expect(checkAndApplyLaunchUpdate(restarted, { attemptStore })).resolves.toBe('deferred');
    expect(restarted.reloadAsync).not.toHaveBeenCalled();
    expect(restarted.checkForUpdateAsync).toHaveBeenCalledOnce();
    expect(restarted.fetchUpdateAsync).toHaveBeenCalledOnce();
    expect(stored).toBe('new');
  });

  it('can check and cache without authority to reload or write a reload marker', async () => {
    const updates = available();
    const set = vi.fn(async () => undefined);
    await expect(checkAndApplyLaunchUpdate(updates, {
      canCheck: () => true, canReload: () => false, attemptStore: { get: async () => null, set },
    })).resolves.toBe('deferred');
    expect(updates.checkForUpdateAsync).toHaveBeenCalledOnce();
    expect(updates.fetchUpdateAsync).toHaveBeenCalledOnce();
    expect(updates.reloadAsync).not.toHaveBeenCalled();
    expect(set).not.toHaveBeenCalled();
  });

  it('does not let an old target marker suppress a different compatible update', async () => {
    const updates = available();
    const set = vi.fn(async () => undefined);
    await expect(checkAndApplyLaunchUpdate(updates, {
      attemptStore: { get: async () => 'previously-failed-target', set },
    })).resolves.toBe('reloading');
    expect(updates.checkForUpdateAsync).toHaveBeenCalledOnce();
    expect(set).toHaveBeenCalledWith('new');
    expect(updates.reloadAsync).toHaveBeenCalledOnce();
  });

  it('contains secure storage errors instead of risking a reload loop', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const updates = available();
    await expect(checkAndApplyLaunchUpdate(updates, {
      attemptStore: { get: async () => null, set: async () => { throw new Error('storage locked'); } },
    })).resolves.toBe('failed');
    expect(updates.reloadAsync).not.toHaveBeenCalled();
  });

  it('checks safety again after storing the target', async () => {
    const updates = available();
    let safe = true;
    await expect(checkAndApplyLaunchUpdate(updates, {
      canReload: () => safe,
      attemptStore: { get: async () => null, set: async () => { safe = false; } },
    })).resolves.toBe('deferred');
    expect(updates.reloadAsync).not.toHaveBeenCalled();
  });

  it('contains network detection errors without requesting an update', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const updates = available();
    await expect(checkAndApplyLaunchUpdate(updates, { isOnline: async () => { throw new Error('network unavailable'); } }))
      .resolves.toBe('failed');
    expect(updates.checkForUpdateAsync).not.toHaveBeenCalled();
  });

  it('guards rollback reloads with a persistent target too', async () => {
    const updates = available();
    updates.fetchUpdateAsync.mockResolvedValue({ isNew: false, isRollBackToEmbedded: true, manifest: { id: 'unused' } });
    await expect(checkAndApplyLaunchUpdate(updates, {
      attemptStore: { get: async () => 'embedded:old', set: vi.fn() },
    })).resolves.toBe('deferred');
    expect(updates.reloadAsync).not.toHaveBeenCalled();
  });
});

describe('launch update runtime', () => {
  it('does nothing when updates are unavailable in the current runtime', async () => {
    const updates = client({ isEnabled: false });

    await expect(checkAndApplyLaunchUpdate(updates)).resolves.toBe('disabled');
    expect(updates.checkForUpdateAsync).not.toHaveBeenCalled();
  });

  it('keeps the current bundle when the channel has no compatible update', async () => {
    const updates = client();

    await expect(checkAndApplyLaunchUpdate(updates)).resolves.toBe('current');
    expect(updates.checkForUpdateAsync).toHaveBeenCalledOnce();
    expect(updates.fetchUpdateAsync).not.toHaveBeenCalled();
    expect(updates.reloadAsync).not.toHaveBeenCalled();
  });

  it('downloads and applies an available compatible update in order', async () => {
    const calls: string[] = [];
    const updates = client({
      checkForUpdateAsync: vi.fn(async () => {
        calls.push('check');
        return { isAvailable: true, isRollBackToEmbedded: false };
      }),
      fetchUpdateAsync: vi.fn(async () => { calls.push('fetch'); return { isNew: true, isRollBackToEmbedded: false }; }),
      reloadAsync: vi.fn(async () => { calls.push('reload'); }),
    });

    await expect(checkAndApplyLaunchUpdate(updates)).resolves.toBe('reloading');
    expect(calls).toEqual(['check', 'fetch', 'reload']);
  });

  it('fetches and applies a rollback-to-embedded directive', async () => {
    const calls: string[] = [];
    const updates = client({
      checkForUpdateAsync: vi.fn(async () => {
        calls.push('check');
        return { isAvailable: false, isRollBackToEmbedded: true };
      }),
      fetchUpdateAsync: vi.fn(async () => {
        calls.push('fetch');
        return { isNew: false, isRollBackToEmbedded: true };
      }),
      reloadAsync: vi.fn(async () => { calls.push('reload'); }),
    });

    await expect(checkAndApplyLaunchUpdate(updates)).resolves.toBe('reloading');
    expect(calls).toEqual(['check', 'fetch', 'reload']);
  });

  it('does not reload when the checked update is unavailable by fetch time', async () => {
    const updates = client({
      checkForUpdateAsync: vi.fn(async () => ({ isAvailable: true, isRollBackToEmbedded: false })),
      fetchUpdateAsync: vi.fn(async () => ({ isNew: false, isRollBackToEmbedded: false })),
    });

    await expect(checkAndApplyLaunchUpdate(updates)).resolves.toBe('current');
    expect(updates.reloadAsync).not.toHaveBeenCalled();
  });

  it.each(['check', 'fetch'] as const)('contains a %s failure and never reloads', async phase => {
    const failure = new Error(`${phase} unavailable`);
    const updates = client({
      checkForUpdateAsync: vi.fn(async () => {
        if (phase === 'check') throw failure;
        return { isAvailable: true, isRollBackToEmbedded: false };
      }),
      fetchUpdateAsync: vi.fn(async () => {
        if (phase === 'fetch') throw failure;
        return { isNew: true, isRollBackToEmbedded: false };
      }),
    });
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    await expect(checkAndApplyLaunchUpdate(updates)).resolves.toBe('failed');
    expect(updates.reloadAsync).not.toHaveBeenCalled();
    expect(warning).toHaveBeenCalledWith(
      'EAS Update launch check failed; continuing with the current bundle.',
      failure,
    );
    warning.mockRestore();
  });

  it('contains a reload failure after a successful download', async () => {
    const failure = new Error('reload unavailable');
    const updates = client({
      checkForUpdateAsync: vi.fn(async () => ({ isAvailable: true, isRollBackToEmbedded: false })),
      reloadAsync: vi.fn(async () => { throw failure; }),
    });
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    await expect(checkAndApplyLaunchUpdate(updates)).resolves.toBe('failed');
    expect(updates.reloadAsync).toHaveBeenCalledOnce();
    expect(warning).toHaveBeenCalledWith(
      'EAS Update launch check failed; continuing with the current bundle.',
      failure,
    );
    warning.mockRestore();
  });
});

describe('launch update budget (owner, 2026-09-28)', () => {
  it('applies an update that arrives within the budget', async () => {
    const updates = client({
      checkForUpdateAsync: vi.fn(async () => ({ isAvailable: true, isRollBackToEmbedded: false })),
    });
    await expect(checkAndApplyLaunchUpdate(updates, { budgetMs: 1500, wait: () => new Promise(() => undefined) }))
      .resolves.toBe('reloading');
    expect(updates.reloadAsync).toHaveBeenCalledOnce();
  });

  it('defers a slow download to the next open and never reloads mid-screen', async () => {
    let finishFetch: (value: { isNew: boolean; isRollBackToEmbedded: boolean }) => void = () => undefined;
    const updates = client({
      checkForUpdateAsync: vi.fn(async () => ({ isAvailable: true, isRollBackToEmbedded: false })),
      fetchUpdateAsync: vi.fn(() => new Promise<{ isNew: boolean; isRollBackToEmbedded: boolean }>((resolve) => {
        finishFetch = resolve;
      })),
    });

    await expect(checkAndApplyLaunchUpdate(updates, { budgetMs: 1500, wait: async () => undefined }))
      .resolves.toBe('deferred');
    finishFetch({ isNew: true, isRollBackToEmbedded: false });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(updates.reloadAsync).not.toHaveBeenCalled();
  });

  it('opens on the current bundle when the update check never settles', async () => {
    const updates = client({
      checkForUpdateAsync: vi.fn(() => new Promise<{
        isAvailable: boolean;
        isRollBackToEmbedded: boolean;
      }>(() => undefined)),
    });

    await expect(checkAndApplyLaunchUpdate(updates, { budgetMs: 1500, wait: async () => undefined }))
      .resolves.toBe('deferred');
    expect(updates.fetchUpdateAsync).not.toHaveBeenCalled();
    expect(updates.reloadAsync).not.toHaveBeenCalled();
  });

  it('opens on the current bundle when reload never settles', async () => {
    let expireBudget: () => void = () => undefined;
    const updates = client({
      checkForUpdateAsync: vi.fn(async () => ({ isAvailable: true, isRollBackToEmbedded: false })),
      reloadAsync: vi.fn(() => new Promise<void>(() => undefined)),
    });

    const result = checkAndApplyLaunchUpdate(updates, {
      budgetMs: 1500,
      wait: () => new Promise<void>((resolve) => { expireBudget = resolve; }),
    });
    await vi.waitFor(() => expect(updates.reloadAsync).toHaveBeenCalledOnce());
    expireBudget();
    await expect(result).resolves.toBe('deferred');
  });

  it('passes straight through when there is nothing new', async () => {
    await expect(checkAndApplyLaunchUpdate(client(), { budgetMs: 1500, wait: () => new Promise(() => undefined) }))
      .resolves.toBe('current');
  });
});
