import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

/**
 * **The house confirmation, shaped like the platform alert — the owner's direction, CV-181.**
 *
 * The reference is the app's own Block confirmation, which is a native `UIAlertController` put up
 * by `Alert.alert`. **We cannot use that one here**, and the reason is not taste: a native alert is
 * dismissed by whichever button you press, so a single "Update" would send somebody to the store
 * and **return them to an unblocked app**. The blocked state has to have no way out. So this is the
 * same shape, built, with dismissal as something the caller decides rather than something the
 * platform assumes.
 *
 * **Shared rather than part of the update gate**, because CV-184, CV-185 and squad-vs-squad's
 * screens all want confirmations and the owner has now chosen the house style for them.
 *
 * The measurements are the platform's, not invented: 270pt wide, 14pt corner, 44pt button rows,
 * hairline separators, 17pt semibold title over a 13pt centred message.
 */

export type AlertDialogAction = {
  label: string;
  onPress: () => void;
  /** `preferred` is the one the dialog is really offering; `destructive` reads as a warning. */
  emphasis?: 'default' | 'preferred' | 'destructive';
};

export type AlertDialogProps = {
  title: string;
  message?: string;
  /** An extra line inside the body, under the message — a failure notice, usually. */
  footnote?: ReactNode;
  /**
   * **Zero actions is a legitimate dialog.** When there is nothing to tap — no store link to send
   * anybody to — the instructions are the whole content. An alert with a button that opens nothing,
   * on a screen with no way out, is worse than an alert with no button.
   */
  actions?: readonly AlertDialogAction[];
  /**
   * **`false` means the backdrop and the Android hardware back button do nothing.** Both are ways
   * out that no control on screen advertises, so a dialog that must not be escaped has to refuse
   * them explicitly.
   */
  dismissible?: boolean;
  onDismiss?: () => void;
};

export function AlertDialog({
  title,
  message,
  footnote,
  actions = [],
  dismissible = true,
  onDismiss,
}: AlertDialogProps) {
  const theme = useTheme();
  const sideBySide = actions.length === 2;

  const tintFor = (emphasis: AlertDialogAction['emphasis']) =>
    emphasis === 'destructive' ? theme.danger : theme.primary;

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={dismissible && onDismiss ? onDismiss : () => undefined}>
      <Pressable
        style={styles.backdrop}
        // Not a control, and never announced as one: the visible buttons are the way through.
        accessible={false}
        onPress={dismissible ? onDismiss : undefined}>
        {/* Swallows taps on the dialog itself so they do not reach the backdrop above. */}
        <Pressable
          accessible={false}
          onPress={() => undefined}
          style={[styles.dialog, { backgroundColor: theme.backgroundElement }]}>
          <View style={styles.body}>
            <ThemedText style={styles.title}>{title}</ThemedText>
            {message !== undefined && (
              <ThemedText themeColor="textSecondary" style={styles.message}>
                {message}
              </ThemedText>
            )}
            {footnote}
          </View>

          {actions.length > 0 && (
            <View
              style={[
                styles.actions,
                sideBySide && styles.actionsRow,
                { borderTopColor: theme.border },
              ]}>
              {actions.map((action, index) => (
                <Pressable
                  key={action.label}
                  accessibilityRole="button"
                  onPress={action.onPress}
                  style={[
                    styles.action,
                    index > 0 && sideBySide && [styles.actionDivide, { borderLeftColor: theme.border }],
                  ]}>
                  <ThemedText
                    style={[
                      styles.actionLabel,
                      action.emphasis === 'preferred' && styles.actionPreferred,
                      { color: tintFor(action.emphasis) },
                    ]}>
                    {action.label}
                  </ThemedText>
                </Pressable>
              ))}
            </View>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    padding: 24,
  },
  dialog: {
    width: 270,
    maxWidth: '100%',
    // A platform measurement, like the 44 and the 17 below — not one of the app's tokens.
    borderRadius: 14,
    overflow: 'hidden',
  },
  body: { paddingHorizontal: 16, paddingTop: 19, paddingBottom: 15, gap: 4 },
  title: { fontSize: 17, fontWeight: '600', textAlign: 'center' },
  message: { fontSize: 13, lineHeight: 18, textAlign: 'center' },
  actions: { borderTopWidth: StyleSheet.hairlineWidth },
  actionsRow: { flexDirection: 'row' },
  action: { flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' },
  actionDivide: { borderLeftWidth: StyleSheet.hairlineWidth },
  actionLabel: { fontSize: 17 },
  actionPreferred: { fontWeight: '600' },
});
