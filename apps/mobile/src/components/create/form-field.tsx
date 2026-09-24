import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

/**
 * A labelled block with its own error line, shared by the two ways a match gets created.
 *
 * `side` is for a field sharing a row with another one.
 *
 * `flex: 1` was previously unconditional, which made it do two different jobs depending
 * on the parent's direction. Inside a two-column row it correctly splits the width; on a
 * stacked field it made the field share the *column's height*, so the venue list — the
 * only field taller than one line — squeezed the kickoff inputs beneath it.
 *
 * The fix is to separate the two uses rather than cap the venue list's height. A fixed
 * height would break again the first time a fourth venue is added, which is precisely
 * the failure mode that produced this bug.
 */
export function Field({
  label,
  error,
  side = false,
  children,
}: {
  label: string;
  error?: string;
  side?: boolean;
  children: React.ReactNode;
}) {
  return (
    <View style={[styles.field, side && styles.fieldSide]}>
      <ThemedText type="label">{label}</ThemedText>
      {children}
      {error && <ThemedText type="caption" themeColor="warning">{error}</ThemedText>}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: Spacing.one },
  fieldSide: { flex: 1, justifyContent: 'flex-end' },
});
