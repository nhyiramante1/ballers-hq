import { LAUNCH_UPDATE_BUDGET_MS, type LaunchUpdateClient, type LaunchUpdateResult } from './app-updates';

export type UpdateBannerState = null | { status: 'downloading' } | { status: 'ready'; note?: string }
  | { status: 'restarting' } | { status: 'restart_failed' };

export function createUpdateBannerController(deps: {
  client: LaunchUpdateClient;
  attemptStore: { get(): Promise<string | null>; set(target: string): Promise<void> };
  isSafe: () => boolean;
  onChange: (state: UpdateBannerState) => void;
}) {
  let state: UpdateBannerState = null;
  let target: string | null = null;
  let stopped = false;
  let dismissed = false;
  let attempted = false;
  let required = false;
  let downloadGeneration = 0;
  let restartGeneration = 0;
  let restartTimer: ReturnType<typeof setTimeout> | undefined;
  const emit = (next: UpdateBannerState) => {
    state = next;
    if (!stopped) deps.onChange(dismissed ? null : next);
  };
  const client: LaunchUpdateClient = {
    get isEnabled() { return deps.client.isEnabled; },
    get updateId() { return deps.client.updateId; },
    checkForUpdateAsync: () => deps.client.checkForUpdateAsync(),
    async fetchUpdateAsync() {
      const token = ++downloadGeneration;
      emit({ status: 'downloading' });
      try {
        const fetched = await deps.client.fetchUpdateAsync();
        if (!stopped && token === downloadGeneration) {
          target = fetched.isRollBackToEmbedded ? `embedded:${deps.client.updateId ?? 'embedded'}`
            : fetched.isNew ? fetched.manifest?.id ?? null : null;
          if (target === deps.client.updateId) target = null;
          emit(target ? { status: 'ready' } : null);
        }
        return fetched;
      } catch (error) {
        if (!stopped && token === downloadGeneration) { target = null; emit(null); }
        throw error;
      }
    },
    async reloadAsync() {
      attempted = true;
      target = null;
      emit(null);
      await deps.client.reloadAsync();
    },
  };
  return {
    client,
    requireUpdate() {
      required = true;
      dismissed = false;
      emit(state);
    },
    hasPending() { return target !== null || state?.status === 'downloading' || attempted; },
    hasAttempted() { return attempted; },
    automaticResult(result: LaunchUpdateResult) {
      if (result === 'failed' || result === 'offline' || result === 'current') { target = null; emit(null); }
    },
    dismiss() {
      if (state?.status === 'restarting') return;
      dismissed = true;
      if (!stopped) deps.onChange(null);
    },
    async restart(automatic = false): Promise<'ignored' | 'busy' | 'failed' | 'reloading'> {
      if (stopped || (dismissed && !(automatic && required)) || state?.status !== 'ready' || !target || (automatic && (!required || attempted))) return 'ignored';
      if (!deps.isSafe()) {
        if (!automatic) emit({ status: 'ready', note: 'Finish your current action and return Home to restart safely.' });
        return 'busy';
      }
      const selected = target;
      if (automatic) dismissed = false;
      const token = ++restartGeneration;
      const deadline = Date.now() + LAUNCH_UPDATE_BUDGET_MS;
      const allowed = () => !stopped && token === restartGeneration && Date.now() < deadline && deps.isSafe();
      attempted = true;
      emit({ status: 'restarting' });
      const timeout = new Promise<'failed'>(resolve => {
        restartTimer = setTimeout(() => {
          if (!stopped && token === restartGeneration) { restartGeneration++; emit({ status: 'restart_failed' }); }
          resolve('failed');
        }, LAUNCH_UPDATE_BUDGET_MS);
      });
      const work = (async () => {
        if (!allowed() || await deps.attemptStore.get() === selected || !allowed()) return 'failed' as const;
        await deps.attemptStore.set(selected);
        if (!allowed()) return 'failed' as const;
        await deps.client.reloadAsync();
        return 'reloading' as const;
      })().catch(() => 'failed' as const);
      const result = await Promise.race([work, timeout]);
      if (result !== 'reloading' && !stopped && token === restartGeneration) {
        clearTimeout(restartTimer);
        restartGeneration++;
        emit({ status: 'restart_failed' });
      }
      return result;
    },
    stop() {
      stopped = true;
      downloadGeneration++;
      restartGeneration++;
      clearTimeout(restartTimer);
    },
  };
}
