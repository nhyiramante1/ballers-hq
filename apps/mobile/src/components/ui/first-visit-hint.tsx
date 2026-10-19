import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useFirstVisitHint } from '@/hooks/use-first-visit-hint';
import { useTheme } from '@/hooks/use-theme';
import { FIRST_VISIT_HINTS, hintSurfaceColor, type FirstVisitHintId } from '@/view-models/first-visit-hints';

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
      testID={`first-visit-hint-${id}`}
      accessibilityRole="summary"
      style={[styles.card, { backgroundColor: hintSurfaceColor(theme), borderColor: theme.primary }]}>
      <View style={styles.head}>
        <View style={styles.heading}>
          <View style={styles.caption}>
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <SymbolView name={HINT_ICON} size={14} weight="semibold" tintColor={theme.primary} />
            </View>
            <ThemedText type="caption" themeColor="primary">TIP</ThemedText>
          </View>
          <ThemedText type="smallBold">{hint.title}</ThemedText>
        </View>
        {/* Still a real button, but quieter than the screen's filled primary action. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Got it: ${hint.title}`}
          accessibilityHint="Dismiss this tip on this device."
          onPress={dismiss}
          style={({ pressed }) => [styles.gotIt, { borderColor: theme.primary }, pressed && styles.pressed]}>
          <ThemedText type="smallBold" themeColor="primary">Got it</ThemedText>
        </Pressable>
      </View>
      <ThemedText type="small">{hint.body}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderLeftWidth: 4, borderRadius: Radius.md, padding: Spacing.compact, gap: Spacing.one },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two },
  heading: { flexGrow: 1, flexShrink: 1, flexBasis: 160, minWidth: 0, gap: Spacing.half },
  caption: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  gotIt: { minHeight: MinTouchTarget, minWidth: MinTouchTarget, marginLeft: 'auto', justifyContent: 'center', borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: Spacing.two },
  pressed: { opacity: 0.8 },
});
