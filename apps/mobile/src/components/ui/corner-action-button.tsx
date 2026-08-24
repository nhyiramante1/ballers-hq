import { Pressable, StyleSheet, type PressableProps } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type CornerActionButtonProps = PressableProps & {
  /** Leading glyph. One character — it decorates the words, it does not replace them. */
  glyph: string;
  /** Visible text. Short: this sits beside a screen title and must not crowd it. */
  label: string;
  /** Spoken text, when the visible label is abbreviated. Defaults to `label`. */
  accessibleLabel?: string;
  tone?: 'primary' | 'secondary';
};

/**
 * A single action, in the corner of a screen title.
 *
 * Exists so an action that is *not* about the screen's current subject has somewhere to
 * live that is visibly not the subject's action stack. `ActionButton` is full-width by
 * habit, and stacking one more of those is what made "Call for ball" read as the third of
 * three things you could do to the next match.
 *
 * **It carries words, not just a glyph.** The first version was a bare `+` circle. A `+`
 * says something will be created and not what — and on a screen whose title is already
 * "Next ball", the one word a reader would supply from context is the wrong one, because
 * this creates a *different* ball rather than acting on that one. The glyph does the
 * "new" and the label does the noun.
 *
 * Height comes from `MinTouchTarget`, not padding: a short label padded to look right is
 * exactly how the tab bar ended up at 31pt.
 */
export function CornerActionButton({
  glyph,
  label,
  accessibleLabel,
  tone = 'secondary',
  disabled,
  accessibilityState,
  style,
  ...props
}: CornerActionButtonProps) {
  const theme = useTheme();
  const backgroundColor = tone === 'primary' ? theme.primary : theme.backgroundSelected;
  const color = tone === 'primary' ? theme.background : theme.text;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibleLabel ?? label}
      accessibilityState={{ ...accessibilityState, disabled: Boolean(disabled) }}
      disabled={disabled}
      style={(state) => [
        styles.button,
        { backgroundColor, borderColor: theme.border },
        (state.pressed || disabled) && styles.dimmed,
        typeof style === 'function' ? style(state) : style,
      ]}
      {...props}>
      {/* One accessible name on the Pressable above, so the glyph and label are not
          announced as two separate strings around it. */}
      <ThemedText type="label" style={{ color }} accessible={false}>
        {glyph} {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: MinTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: Spacing.two,
  },
  dimmed: { opacity: 0.58 },
});
