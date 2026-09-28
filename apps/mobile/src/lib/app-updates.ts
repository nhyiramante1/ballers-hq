export type LaunchUpdateResult = 'disabled' | 'current' | 'reloading' | 'deferred' | 'failed';

export type LaunchUpdateClient = {
  readonly isEnabled: boolean;
  checkForUpdateAsync(): Promise<{ isAvailable: boolean; isRollBackToEmbedded: boolean }>;
  fetchUpdateAsync(): Promise<{ isNew: boolean; isRollBackToEmbedded: boolean }>;
  reloadAsync(): Promise<void>;
};

/**
 * **How long the launch waits for an update — owner, 2026-09-28.** Build 20's first open showed the
 * entry screen, restarted into the downloaded update, and showed it again. Now the loading screen
 * stays up while the check runs; an update that arrives within this budget is applied underneath it,
 * and one that does not is left to download and take effect on the next open — never a restart in
 * the middle of a screen.
 */
export const LAUNCH_UPDATE_BUDGET_MS = 1500;

/**
 * Download and apply a compatible update. Every failure is contained: offline launches and
 * update-service errors must continue with the bundle already on the device.
 *
 * With `budgetMs`, a download that has not finished in time returns `deferred` and never reloads:
 * `expo-updates` launches the finished download on the next cold start by itself.
 */
export async function checkAndApplyLaunchUpdate(
  client: LaunchUpdateClient,
  { budgetMs, wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)) }: {
    budgetMs?: number;
    wait?: (ms: number) => Promise<void>;
  } = {},
): Promise<LaunchUpdateResult> {
  if (!client.isEnabled) return 'disabled';

  let expired = false;
  const work = (async (): Promise<LaunchUpdateResult> => {
    const update = await client.checkForUpdateAsync();
    if (!update.isAvailable && !update.isRollBackToEmbedded) return 'current';
    const fetched = await client.fetchUpdateAsync();
    // A check and fetch are separate network operations. If the selected update disappeared
    // between them, keep running the current bundle instead of reloading it pointlessly.
    if (!fetched.isNew && !fetched.isRollBackToEmbedded) return 'current';
    if (expired) return 'deferred';
    await client.reloadAsync();
    return 'reloading';
  })();

  try {
    if (budgetMs === undefined) return await work;
    const timeout = wait(budgetMs).then((): LaunchUpdateResult => {
      expired = true;
      return 'deferred';
    });
    // The download keeps going after the budget; its failure must not surface unhandled.
    work.catch(() => undefined);
    return await Promise.race([work, timeout]);
  } catch (error) {
    console.warn('EAS Update launch check failed; continuing with the current bundle.', error);
    return 'failed';
  }
}
