import { APP_NAME, BUNDLE_ID } from '@campus-ball/shared/config';
import { useCallback, useEffect, useReducer, useState } from 'react';
import { AppState, Linking, Platform, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { AlertDialog, type AlertDialogAction } from '@/components/ui/alert-dialog';
import { CLIENT_BUILD, fetchClientBuildPolicy } from '@/lib/client-build';
import {
  initialUpdateGateState,
  storeUrl,
  updateGate,
  updateGateReducer,
  type UpdateGate,
} from '@/view-models/client-build';

type ClientUpdateGateScreenProps = {
  gate: Exclude<UpdateGate, 'none'>;
  updateUrl: string | null;
  updateError?: string | null;
  onUpdate: () => void;
  onDismiss: () => void;
};

/**
 * **Four states, one dialog — the owner's direction.**
 *
 * The reference is the app's own Block confirmation, and the house style for every confirmation
 * from here on lives in `ui/alert-dialog`. This file is now only the mapping: *given the gate, the
 * link and whether the store refused, what does that dialog say and what can you tap?*
 *
 * **The presentation is the dialog's; the decisions are here and in `view-models/client-build`.**
 * Two of them are easy to lose without leaving a visible trace, so they are pinned as composition
 * rather than as markup: **`dismissible={false}` while blocked**, and **the alert role on a store
 * that refused to open.** `ui/alert-dialog` proves separately that `dismissible={false}` actually
 * refuses the backdrop and the hardware back button.
 */
export function ClientUpdateGateScreen({
  gate,
  updateUrl,
  updateError = null,
  onUpdate,
  onDismiss,
}: ClientUpdateGateScreenProps) {
  const blocked = gate === 'blocked';

  /**
   * **No link means no button, and the instructions become the message.** A dialog with nothing to
   * tap is unusual; a button that opens nothing, on a dialog somebody cannot dismiss, is worse.
   */
  const message = updateUrl
    ? blocked
      ? 'This version is no longer supported. Install the latest version to keep using the app.'
      : 'Install the latest version for the newest fixes and improvements.'
    : `This version is no longer supported. Open the App Store or Play Store and search for ${APP_NAME}.`;

  const update: AlertDialogAction = {
    label: 'Update app',
    onPress: onUpdate,
    emphasis: 'preferred',
  };

  return (
    <AlertDialog
      title={blocked ? `Update ${APP_NAME} to continue` : `A newer ${APP_NAME} is ready`}
      message={message}
      footnote={
        updateError ? (
          <ThemedText accessibilityRole="alert" themeColor="warning" style={styles.footnote}>
            {updateError}
          </ThemedText>
        ) : undefined
      }
      /**
       * Blocked with nowhere to send anybody is the one state with no actions at all — the message
       * above carries the instructions instead.
       */
      actions={updateUrl === null
        ? []
        : blocked
          ? [update]
          : [{ label: 'Not now', onPress: onDismiss }, update]}
      /** The block has no way out: not the backdrop, not the hardware back button. */
      dismissible={!blocked}
      onDismiss={onDismiss}
    />
  );
}

/**
 * Checks on launch and every return to the foreground. The AppState wiring remains a device seam;
 * the reducer owns the recurring-dismissal policy and the screen above owns visible composition.
 */
export function ClientUpdateGate() {
  const [state, dispatch] = useReducer(
    (current: typeof initialUpdateGateState, event: Parameters<typeof updateGateReducer>[1]) =>
      updateGateReducer(current, event).state,
    initialUpdateGateState,
  );
  const [updateError, setUpdateError] = useState<string | null>(null);

  const opened = useCallback(() => {
    setUpdateError(null);
    dispatch({ type: 'opened' });
    void fetchClientBuildPolicy()
      .then((policy) => dispatch({ type: 'policy-answered', policy }))
      .catch(() => dispatch({ type: 'policy-answered', policy: null }));
  }, []);

  useEffect(() => {
    if (CLIENT_BUILD === null) return;
    opened();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') opened();
    });
    return () => subscription.remove();
  }, [opened]);

  const gate = updateGate(CLIENT_BUILD, state.policy, state.nudgeDismissedThisOpen);
  if (gate === 'none') return null;
  const updateUrl = storeUrl(Platform.OS, state.policy?.appStoreUrl ?? null, BUNDLE_ID);

  const openUpdate = () => {
    if (!updateUrl) return;
    setUpdateError(null);
    void Linking.openURL(updateUrl).catch(() => {
      setUpdateError(`Could not open the app store. Search for ${APP_NAME} on your device.`);
    });
  };

  return (
    <ClientUpdateGateScreen
      gate={gate}
      updateUrl={updateUrl}
      updateError={updateError}
      onUpdate={openUpdate}
      onDismiss={() => dispatch({ type: 'nudge-dismissed' })}
    />
  );
}

const styles = StyleSheet.create({
  footnote: { fontSize: 13, lineHeight: 18, textAlign: 'center' },
});
