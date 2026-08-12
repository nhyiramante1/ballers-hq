import { Pressable, StyleSheet, type PressableProps } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type ActionButtonProps = PressableProps & {
  label: string;
  tone?: 'primary' | 'secondary' | 'warning';
};

export function ActionButton({ label, tone = 'primary', disabled, style, ...props }: ActionButtonProps) {
  const theme = useTheme();
  const backgroundColor =
    tone === 'primary' ? theme.primary : tone === 'warning' ? theme.warning : theme.backgroundSelected;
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
