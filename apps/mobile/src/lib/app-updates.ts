export type LaunchUpdateResult = 'disabled' | 'offline' | 'current' | 'reloading' | 'deferred' | 'failed';

export type LaunchUpdateClient = {
  readonly isEnabled: boolean;
  readonly updateId?: string | null;
  checkForUpdateAsync(): Promise<{ isAvailable: boolean; isRollBackToEmbedded: boolean; manifest?: { id?: string } }>;
  fetchUpdateAsync(): Promise<{ isNew: boolean; isRollBackToEmbedded: boolean; manifest?: { id?: string } }>;
  reloadAsync(): Promise<void>;
};

/**
 * **How long the launch waits for an update — owner, 2026-09-28.** Build 20's first open showed the
 * entry screen, restarted into the downloaded update, and showed it again. Now the loading screen
 * stays up while the check runs; an update that arrives within this budget is applied underneath it,
 * and one that does not is left to download and take effect on the next open — never a restart in
 * the middle of a screen.
 */
export const LAUNCH_UPDATE_BUDGET_MS = 8000;

/**
 * Download and apply a compatible update. Every failure is contained: offline launches and
 * update-service errors must continue with the bundle already on the device.
 *
 * With `budgetMs`, a download that has not finished in time returns `deferred` and never reloads:
 * `expo-updates` launches the finished download on the next cold start by itself.
 */
export async function checkAndApplyLaunchUpdate(
  client: LaunchUpdateClient,
  { budgetMs = LAUNCH_UPDATE_BUDGET_MS, wait, isOnline, canReload = () => true, canCheck = canReload, onDownloading,
    attemptStore, now = Date.now }: {
    budgetMs?: number;
    wait?: (ms: number) => Promise<void>;
    isOnline?: () => Promise<boolean>;
    canReload?: () => boolean;
    canCheck?: () => boolean;
    onDownloading?: () => void;
    attemptStore?: { get(): Promise<string | null>; set(target: string): Promise<void> };
    now?: () => number;
  } = {},
): Promise<LaunchUpdateResult> {
  if (!client.isEnabled) return 'disabled';

  let expired = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = now() + budgetMs;
  const permitted = () => !expired && now() < deadline && canReload();
  const checkPermitted = () => !expired && now() < deadline && canCheck();
  const work = (async (): Promise<LaunchUpdateResult> => {
    if (!checkPermitted()) return 'deferred';
    if (isOnline && !await isOnline()) return 'offline';
    if (!checkPermitted()) return 'deferred';
    const update = await client.checkForUpdateAsync();
    if (!update.isAvailable && !update.isRollBackToEmbedded) return 'current';
    if (!checkPermitted()) return 'deferred';
    onDownloading?.();
    const fetched = await client.fetchUpdateAsync();
    // A check and fetch are separate network operations. If the selected update disappeared
    // between them, keep running the current bundle instead of reloading it pointlessly.
    if (!fetched.isNew && !fetched.isRollBackToEmbedded) return 'current';
    if (!permitted()) return 'deferred';
    if (attemptStore) {
      const target = fetched.isRollBackToEmbedded
        ? `embedded:${client.updateId ?? 'embedded'}` : fetched.manifest?.id;
      if (!target) return 'deferred';
      if (target === client.updateId) return 'current';
      if (await attemptStore.get() === target || !permitted()) return 'deferred';
      await attemptStore.set(target);
      if (!permitted()) return 'deferred';
    }
    await client.reloadAsync();
    return 'reloading';
  })();

  try {
    const timeout = (wait ? wait(budgetMs) : new Promise<void>(resolve => {
      timer = setTimeout(resolve, budgetMs);
    })).then((): LaunchUpdateResult => {
      expired = true;
      return 'deferred';
    });
    // The download keeps going after the budget; its failure must not surface unhandled.
    work.catch(() => undefined);
    return await Promise.race([work, timeout]);
  } catch (error) {
    console.warn('EAS Update launch check failed; continuing with the current bundle.', error);
    return 'failed';
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
