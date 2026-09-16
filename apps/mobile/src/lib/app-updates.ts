export type LaunchUpdateResult = 'disabled' | 'current' | 'reloading' | 'failed';

export type LaunchUpdateClient = {
  readonly isEnabled: boolean;
  checkForUpdateAsync(): Promise<{ isAvailable: boolean; isRollBackToEmbedded: boolean }>;
  fetchUpdateAsync(): Promise<{ isNew: boolean; isRollBackToEmbedded: boolean }>;
  reloadAsync(): Promise<void>;
};

/**
 * Download and immediately apply a compatible update. Every failure is contained: offline
 * launches and update-service errors must continue with the bundle already on the device.
 */
export async function checkAndApplyLaunchUpdate(
  client: LaunchUpdateClient,
): Promise<LaunchUpdateResult> {
  if (!client.isEnabled) return 'disabled';

  try {
    const update = await client.checkForUpdateAsync();
    if (!update.isAvailable && !update.isRollBackToEmbedded) return 'current';
    const fetched = await client.fetchUpdateAsync();
    // A check and fetch are separate network operations. If the selected update disappeared
    // between them, keep running the current bundle instead of reloading it pointlessly.
    if (!fetched.isNew && !fetched.isRollBackToEmbedded) return 'current';
    await client.reloadAsync();
    return 'reloading';
  } catch (error) {
    console.warn('EAS Update launch check failed; continuing with the current bundle.', error);
    return 'failed';
  }
}
