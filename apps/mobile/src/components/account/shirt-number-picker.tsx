import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Numbers people reach for first; one tap instead of opening the keyboard. */
export const QUICK_SHIRT_NUMBERS = ['7', '9', '10', '11', '14', '23'] as const;

/**
 * **"Pick your number" — owner, 2026-09-28: most people never set one.** A plain optional field read as
 * something to skip, so the number gets its own card: highlighted while empty, the numbers people
 * usually want one tap away, any other number up to 99 typed below. Still optional — skipping it just
 * leaves the shirt asking.
 */
export function ShirtNumberPicker({ value, disabled = false, onChange }: {
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const theme = useTheme();
  const empty = value.trim() === '';
  return (
    <View
      style={[styles.card, {
        borderColor: empty ? theme.primary : theme.border,
        backgroundColor: empty ? theme.backgroundSelected : theme.backgroundElement,
      }]}>
      <View style={styles.head}>
        <ThemedText type="smallBold">{empty ? 'Pick your number' : `Your number: ${value.trim()}`}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          It goes on the back of your shirt and beside your name in lineups.
        </ThemedText>
      </View>
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Popular shirt numbers">
        {QUICK_SHIRT_NUMBERS.map((number) => {
          const selected = value.trim() === number;
          return (
            <Pressable
              key={number}
              accessibilityRole="radio"
              accessibilityLabel={`Number ${number}`}
              accessibilityState={{ checked: selected, disabled }}
              disabled={disabled}
              onPress={() => onChange(number)}
              style={({ pressed }) => [
                styles.chip,
                { borderColor: selected ? theme.primary : theme.border },
                selected && { backgroundColor: theme.primary },
                pressed && !selected && { backgroundColor: theme.backgroundElement },
              ]}>
              <ThemedText type="smallBold" style={{ color: selected ? theme.onPrimary : theme.text }}>{number}</ThemedText>
            </Pressable>
          );
        })}
      </View>
      <TextInput
        accessibilityLabel="Your shirt number"
        keyboardType="number-pad"
        maxLength={2}
        value={value}
        onChangeText={onChange}
        placeholder="Or type any number, 1–99"
        placeholderTextColor={theme.textSecondary}
        editable={!disabled}
        style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1.5, borderRadius: Radius.lg, padding: Spacing.three, gap: Spacing.two },
  head: { gap: Spacing.half },
  row: { flexDirection: 'row', gap: Spacing.one },
  chip: {
    flex: 1,
    minHeight: MinTouchTarget,
    borderWidth: 1,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: { minHeight: MinTouchTarget, borderRadius: Radius.md, borderWidth: 1, paddingHorizontal: Spacing.two },
});
