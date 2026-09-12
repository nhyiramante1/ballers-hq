import { APP_NAME, BUNDLE_ID } from '@campus-ball/shared/config';
import { useCallback, useEffect, useReducer, useState } from 'react';
import { AppState, Linking, Modal, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { CLIENT_BUILD, fetchClientBuildPolicy } from '@/lib/client-build';
import { useTheme } from '@/hooks/use-theme';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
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

/** The two visible CV-181 states, kept prop-driven so composition and actions are renderable. */
export function ClientUpdateGateScreen({
  gate,
  updateUrl,
  updateError = null,
  onUpdate,
  onDismiss,
}: ClientUpdateGateScreenProps) {
  const theme = useTheme();
  const blocked = gate === 'blocked';

  return (
    <Modal
      visible
      animationType="fade"
      presentationStyle="fullScreen"
      onRequestClose={blocked ? () => undefined : onDismiss}>
      <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
        <View style={styles.centered}>
          <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
            <ThemedText type="caption" themeColor={blocked ? 'warning' : 'primary'}>
              {blocked ? 'UPDATE REQUIRED' : 'UPDATE AVAILABLE'}
            </ThemedText>
            <ThemedText type="title">
              {blocked ? `Update ${APP_NAME} to continue` : `A newer ${APP_NAME} is ready`}
            </ThemedText>
            <ThemedText themeColor="textSecondary">
              {blocked
                ? 'This version is no longer supported. Install the latest version to keep using the app.'
                : 'Install the latest version for the newest fixes and improvements.'}
            </ThemedText>
            {updateUrl ? (
              <ActionButton label="Update app" onPress={onUpdate} />
            ) : (
              <ThemedText accessibilityRole="alert" themeColor="textSecondary">
                Open your device&apos;s app store and search for {APP_NAME}.
              </ThemedText>
            )}
            {updateError && (
              <ThemedText accessibilityRole="alert" themeColor="warning">{updateError}</ThemedText>
            )}
            {!blocked && (
              <ActionButton label="Not now" tone="secondary" onPress={onDismiss} />
            )}
          </View>
        </View>
      </SafeAreaView>
    </Modal>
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
  safeArea: { flex: 1 },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.three,
  },
  card: {
    width: '100%',
    maxWidth: MaxContentWidth,
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.four,
    gap: Spacing.three,
  },
});
