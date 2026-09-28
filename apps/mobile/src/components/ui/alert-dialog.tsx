import { BlurView } from 'expo-blur';
import type { ReactNode } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * **The material, and why it is two different things — CV-181.**
 *
 * A platform alert is translucent over a blur, and the owner's note was that without it the dialog
 * "looks unfinished". **`expo-blur` renders natively on iOS. On Android its blur is an experimental
 * method that can be absent or poor**, so Android takes the opaque raised surface instead. **Both
 * have to look deliberate** — the fallback is not a failed effect, it is the Android appearance.
 *
 * **The surface is the raised token, not the element token.** The first version used
 * `backgroundElement`, the same colour as every card, so the most-raised surface in the app lifted
 * about half as far off the background as the platform's does.
 */
const BLUR_INTENSITY = 40;

/**
 * **Light or dark is read off the palette, not asked of a second provider.** The palette is already
 * the resolved answer; consulting `useThemePreference` as well would give this component two
 * sources of truth for one fact — and would ignore the theme a caller passed in.
 */
function isDarkSurface(hex: string): boolean {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!match) return true;
  const [r, g, b] = match.slice(1).map((part) => parseInt(part, 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 128;
}

/** Hex to rgba, so the translucent material stays derived from the token rather than copied. */
function withAlpha(hex: string, alpha: number): string {
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(hex);
  // `#abc` is `#aabbcc`. Without this the helper returned the colour unchanged — silently opaque,
  // which is the one failure a translucent material must not have.
  const full = short ? `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}` : hex;
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(full);
  if (!match) return hex;
  const [r, g, b] = match.slice(1).map((part) => parseInt(part, 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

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
  const dark = isDarkSurface(theme.background);
  const blurred = Platform.OS === 'ios';
  const surface = blurred
    ? withAlpha(theme.backgroundSelected, dark ? 0.72 : 0.8)
    : theme.backgroundSelected;
  /**
   * **Not `theme.border`.** That token is a few points from the surface it sits on, so the
   * hairlines all but disappeared — and on an alert those rules are most of what makes it read as
   * built rather than drawn.
   */
  const separator = withAlpha(theme.textSecondary, 0.22);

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
          style={[styles.dialog, { backgroundColor: surface }]}>
          {blurred && (
            <BlurView
              intensity={BLUR_INTENSITY}
              tint={dark ? 'dark' : 'light'}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
          )}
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
                { borderTopColor: separator },
              ]}>
              {actions.map((action, index) => (
                <Pressable
                  key={action.label}
                  accessibilityRole="button"
                  onPress={action.onPress}
                  style={[
                    styles.action,
                    sideBySide && styles.actionGrow,
                    index > 0 && sideBySide && [styles.actionDivide, { borderLeftColor: separator }],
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
  /**
   * **`minHeight`, and `flex` only when the buttons sit side by side.**
   *
   * It was `{ flex: 1, height: 44 }` for both shapes. With two buttons the row is horizontal, the
   * flex spreads them across it and the height survives. **With one button the row is a column, so
   * `flex: 1` grows it from a zero basis inside a parent sized by its own content** — and the 44
   * collapsed to the height of the text, which is what the owner measured.
   */
  action: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.two },
  actionGrow: { flex: 1 },
  actionDivide: { borderLeftWidth: StyleSheet.hairlineWidth },
  // Centred even when a label wraps — owner, 2026-09-28: "View invitations" sat off centre.
  actionLabel: { fontSize: 17, textAlign: 'center' },
  actionPreferred: { fontWeight: '600' },
});
