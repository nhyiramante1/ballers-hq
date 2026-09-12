import { APP_NAME, BUNDLE_ID } from '@campus-ball/shared/config';
import { SymbolView } from 'expo-symbols';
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

/**
 * **The two states are built differently on purpose, because they are opposite moments.**
 *
 * The first version drew one bordered card, centred, for both — the same shape in two colours. That
 * reads as a web dialog rather than as this app, and on the blocking state it says the wrong thing:
 * **a card floating over a background implies something behind it you can get back to**, and there
 * is nothing behind it. That is the whole point of the state.
 *
 * So: **blocked is the screen** — full bleed, no card, no border, the action where a primary action
 * sits everywhere else in the app. **The nudge is a sheet at the bottom**, with the app still
 * visible behind it, because "Not now" only means anything if there is something to go back to.
 *
 * Nothing here decides anything. `updateGate` in `view-models/client-build` does, and the five
 * behaviours this component must keep are pinned in its test file — including the two a redesign
 * could most easily drop without leaving a visible trace: the hardware back button while blocked,
 * and the alert role on a store that refused to open.
 */
export function ClientUpdateGateScreen({
  gate,
  updateUrl,
  updateError = null,
  onUpdate,
  onDismiss,
}: ClientUpdateGateScreenProps) {
  const theme = useTheme();

  /**
   * Shared between both states so a store that cannot be reached, and a store with no link to
   * begin with, say the same thing in the same place wherever the person meets them.
   */
  const action = (
    <>
      {updateUrl ? (
        <ActionButton label="Update app" onPress={onUpdate} />
      ) : (
        <ThemedText type="small" accessibilityRole="alert" themeColor="textSecondary">
          {`Open the App Store or Play Store and search for ${APP_NAME}.`}
        </ThemedText>
      )}
      {updateError && (
        <ThemedText type="small" accessibilityRole="alert" themeColor="warning">
          {updateError}
        </ThemedText>
      )}
    </>
  );

  if (gate === 'blocked') {
    return (
      <Modal
        visible
        animationType="fade"
        presentationStyle="fullScreen"
        /**
         * **A block with a back door is not a block.** Android's hardware back arrives here, and
         * no control on the screen reveals it — so losing this would leave no visible trace.
         */
        onRequestClose={() => undefined}>
        <SafeAreaView style={[styles.fill, { backgroundColor: theme.background }]}>
          <View style={styles.blockedBody}>
            <SymbolView
              name={{ ios: 'exclamationmark.triangle.fill', android: 'warning', web: 'warning' }}
              size={44}
              tintColor={theme.warning}
            />
            <ThemedText type="title" style={styles.centred}>
              {`Update ${APP_NAME} to continue`}
            </ThemedText>
            <ThemedText themeColor="textSecondary" style={styles.centred}>
              This version is no longer supported. Install the latest version to keep using the app.
            </ThemedText>
          </View>
          {/* Pinned low, where every other screen puts the thing you came to do. */}
          <View style={styles.blockedAction}>{action}</View>
        </SafeAreaView>
      </Modal>
    );
  }

  return (
    <Modal visible animationType="slide" transparent onRequestClose={onDismiss}>
      {/* Deliberately unpainted: the app stays visible behind the sheet, which is what makes
          "Not now" an honest offer rather than a second kind of block. */}
      <View style={styles.sheetLayer}>
        <SafeAreaView
          edges={['bottom']}
          style={[
            styles.sheet,
            { backgroundColor: theme.backgroundElement, borderColor: theme.border },
          ]}>
          <View style={styles.sheetHeading}>
            <SymbolView
              name={{ ios: 'arrow.down.circle.fill', android: 'download', web: 'download' }}
              size={22}
              tintColor={theme.primary}
            />
            <ThemedText type="section">{`A newer ${APP_NAME} is ready`}</ThemedText>
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            Install the latest version for the newest fixes and improvements.
          </ThemedText>
          {action}
          <ActionButton label="Not now" tone="secondary" onPress={onDismiss} />
        </SafeAreaView>
      </View>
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
  fill: { flex: 1 },
  centred: { textAlign: 'center' },
  blockedBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    width: '100%',
  },
  blockedAction: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.four,
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    width: '100%',
  },
  sheetLayer: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopWidth: 1,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    padding: Spacing.four,
    gap: Spacing.two,
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    width: '100%',
  },
  sheetHeading: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
});
