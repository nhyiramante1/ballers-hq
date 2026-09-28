import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useFirstVisitHint } from '@/hooks/use-first-visit-hint';
import { useTheme } from '@/hooks/use-theme';
import { FIRST_VISIT_HINTS, type FirstVisitHintId } from '@/view-models/first-visit-hints';

const HINT_ICON = { ios: 'lightbulb.fill', android: 'lightbulb', web: 'lightbulb' } as const;

/**
 * The first time a screen opens on this device, one card says what the screen is for; "Got it"
 * retires it for good. Renders nothing until the seen-list has loaded, so a dismissed hint never
 * flashes back.
 */
export function FirstVisitHint({ id }: { id: FirstVisitHintId }) {
  const theme = useTheme();
  const { visible, dismiss } = useFirstVisitHint(id);
  if (!visible) return null;
  const hint = FIRST_VISIT_HINTS[id];
  return (
    <View
      accessibilityRole="summary"
      style={[styles.card, { backgroundColor: theme.backgroundSelected, borderColor: theme.primary }]}>
      <View style={styles.head}>
        <SymbolView name={HINT_ICON} size={18} weight="semibold" tintColor={theme.primary} />
        <ThemedText type="smallBold" style={styles.title}>{hint.title}</ThemedText>
        {/* A filled pill, not a text link — owner, 2026-09-28: "the ok doesn't look like a button". */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Got it: ${hint.title}`}
          hitSlop={8}
          onPress={dismiss}
          style={({ pressed }) => [styles.gotIt, { backgroundColor: theme.primary }, pressed && styles.pressed]}>
          <ThemedText type="smallBold" style={{ color: theme.onPrimary }}>Got it</ThemedText>
        </Pressable>
      </View>
      <ThemedText type="small" themeColor="textSecondary">{hint.body}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.three, gap: Spacing.one },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  title: { flex: 1 },
  gotIt: { borderRadius: Radius.pill, paddingHorizontal: Spacing.three, paddingVertical: Spacing.one },
  pressed: { opacity: 0.8 },
});
