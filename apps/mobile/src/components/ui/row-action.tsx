import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * A control that sits *inside* a row, beside the content it acts on.
 *
 * **`ActionButton` is the wrong shape in a list, and that has now been reported on two screens.**
 * It is a 48pt filled slab built to be the one thing a screen is for; handing one to every row
 * makes the list's least important control its loudest. On Squads that was `Leave` in amber,
 * larger than the squad names beside it. On a match roster it is `View profile`, which took
 * enough width that a name as ordinary as "Marcus Hale" was left a column too narrow to fit a
 * word and broke mid-word into "Marc / us / Hale".
 *
 * Sized to its text with a hairline border instead of a fill, while keeping the full tappable
 * height — `MinTouchTarget` is the floor, so this is quieter without being harder to hit. A row
 * that arms into something irreversible should still swap this for a real `ActionButton`: at that
 * point the control *is* what the screen is for, and it should look like it.
 */
export function RowAction({ label, tone = 'secondary', disabled, accessibilityLabel, onPress }: {
  label: string;
  tone?: 'secondary' | 'primary';
  disabled?: boolean;
  accessibilityLabel: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      style={(state) => [
        styles.action,
        { borderColor: tone === 'primary' ? theme.primary : theme.border },
        (state.pressed || disabled) && styles.dimmed,
      ]}
      onPress={onPress}>
      <ThemedText type="smallBold" themeColor={tone === 'primary' ? 'primary' : 'textSecondary'}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  action: {
    minHeight: MinTouchTarget,
    justifyContent: 'center',
    paddingHorizontal: Spacing.two,
    borderWidth: 1,
    borderRadius: Radius.md,
  },
  dimmed: { opacity: 0.58 },
});
