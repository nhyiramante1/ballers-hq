import { Pressable, StyleSheet, type PressableProps } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * **What each tone means, so a person can learn it — CV-80.**
 *
 * The sweep's first finding was that `secondary` meant two opposite things: the safe retreat
 * (*Back*, *Keep my account*) and *"Cancel this ball"*, which calls a match off for everybody.
 * **A colour that means both cannot be learned.** So the tiers now answer one question each:
 *
 * - `primary` — the thing this screen is for. One per screen, or it stops meaning anything.
 * - `secondary` — **the way out, and only that.** Back, Cancel, Keep my account, Keep the ball on.
 * - `warning` — a serious step that is not irreversible.
 * - `danger` — **this cannot be undone.** Calling a ball off, deleting an account.
 *
 * **`danger` is not "removes something".** `Remove` on `roster-row` looks destructive and is
 * not: it exists to undo a mis-tap and the player can be added back, and its own comment says a
 * second tap would defeat what it is for. **Recolouring by verb rather than by consequence is the
 * mistake a sweep run from a list makes**, and that row is recorded as a non-finding for it.
 */
type ActionButtonProps = PressableProps & {
  label: string;
  tone?: 'primary' | 'secondary' | 'warning' | 'danger';
};

export function ActionButton({ label, tone = 'primary', disabled, style, ...props }: ActionButtonProps) {
  const theme = useTheme();
  /**
   * `theme.danger` already existed in both schemes and nothing could reach it — the tier was
   * missing, not the colour. Adding the tone is wiring rather than palette design.
   */
  const backgroundColor =
    tone === 'primary' ? theme.primary
      : tone === 'danger' ? theme.danger
        : tone === 'warning' ? theme.warning
          : theme.backgroundSelected;
  const color = tone === 'secondary' ? theme.text : theme.background;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      style={(state) => [
        styles.button,
        { backgroundColor },
        (state.pressed || disabled) && styles.dimmed,
        typeof style === 'function' ? style(state) : style,
      ]}
      {...props}>
      <ThemedText type="label" style={{ color }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.compact,
  },
  dimmed: { opacity: 0.58 },
});
