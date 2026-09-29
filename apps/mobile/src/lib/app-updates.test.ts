import { describe, expect, it, vi } from 'vitest';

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
