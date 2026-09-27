import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { HowItWorksStep } from '@/view-models/organiser-home';

/**
 * **"A basic graphic showing how the app works" — owner, 2026-09-26.** Numbered steps joined by a
 * line, drawn rather than described, for the screens that are empty because nothing has happened
 * yet. It sits on those empty states only, so it disappears on its own once there is something real
 * to show — the owner's rule that it must not become repetitive for people who already know.
 */
export function HowItWorks({ steps, title = 'How it works' }: { steps: readonly HowItWorksStep[]; title?: string }) {
  const theme = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${title}: ${steps.map((step, index) => `${index + 1}, ${step.title}. ${step.body}`).join(' ')}`}
      style={[styles.panel, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <ThemedText type="label" themeColor="textSecondary">{title.toUpperCase()}</ThemedText>
      <View style={styles.steps}>
        {steps.map((step, index) => (
          <View key={step.title} style={styles.step}>
            <View style={styles.markerRow}>
              <View style={[styles.rule, { backgroundColor: index === 0 ? 'transparent' : theme.border }]} />
              <View style={[styles.marker, { backgroundColor: theme.primary }]}>
                <ThemedText type="smallBold" style={{ color: theme.onPrimary }}>{index + 1}</ThemedText>
              </View>
              <View style={[styles.rule, { backgroundColor: index === steps.length - 1 ? 'transparent' : theme.border }]} />
            </View>
            <ThemedText type="smallBold" style={styles.center}>{step.title}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={styles.center}>{step.body}</ThemedText>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: Spacing.compact, padding: Spacing.three, borderWidth: 1, borderRadius: Radius.lg },
  steps: { flexDirection: 'row' },
  step: { flex: 1, alignItems: 'center', gap: Spacing.one },
  markerRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  rule: { flex: 1, height: 2 },
  marker: { width: 30, height: 30, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center', paddingHorizontal: Spacing.half },
});
