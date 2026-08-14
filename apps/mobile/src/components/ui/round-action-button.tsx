import { Pressable, StyleSheet, type PressableProps } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type RoundActionButtonProps = PressableProps & {
  /** The glyph. One or two characters — this is a circle, not a label. */
  glyph: string;
  /** Always required: the glyph alone tells a screen reader nothing. */
  label: string;
  tone?: 'primary' | 'secondary';
};

/**
 * A single action, in a corner.
 *
 * Exists so an action that is *not* about the screen's current subject has somewhere to
 * live that is visibly not the subject's action stack. `ActionButton` is full-width by
 * habit and stacking one more of those is what made "Call for ball" read as the third of
 * three things you could do to the next match.
 *
 * `MinTouchTarget` rather than padding: the glyph is one character, so padding tuned to
 * look right would leave the target undersized — which is exactly how the tab bar ended
 * up at 31pt.
 *
 * Icon-only is a real trade. A `+` is conventional enough to be legible without a caption
 * and it keeps the header quiet, but it is less obvious than a word to someone opening the
 * app for the first time. That is survivable **only because the empty state still offers
 * the labelled action as its primary control** — the one time nobody has seen this screen
 * before is the one time the full label is on it. Do not remove that button on the grounds
 * that this one exists.
 */
export function RoundActionButton({
  glyph,
  label,
  tone = 'secondary',
  disabled,
  style,
  ...props
}: RoundActionButtonProps) {
  const theme = useTheme();
  const backgroundColor = tone === 'primary' ? theme.primary : theme.backgroundSelected;
  const color = tone === 'primary' ? theme.background : theme.text;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      style={(state) => [
        styles.button,
        { backgroundColor, borderColor: theme.border },
        (state.pressed || disabled) && styles.dimmed,
        typeof style === 'function' ? style(state) : style,
      ]}
      {...props}>
      <ThemedText type="section" style={{ color, lineHeight: undefined }}>
        {glyph}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: MinTouchTarget,
    height: MinTouchTarget,
    borderRadius: MinTouchTarget / 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dimmed: { opacity: 0.58 },
});
