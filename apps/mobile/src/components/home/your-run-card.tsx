import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { YourRun } from '@/view-models/home-result-banner';

export function YourRunCard({ run }: { run: YourRun }) {
  const theme = useTheme();
  return (
    <View
      accessibilityLabel={`Your run, ${run.headline}, ${run.showRate}`}
      style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <ThemedText type="caption" themeColor="primary">YOUR RUN</ThemedText>
      <ThemedText type="section">{run.headline}</ThemedText>
      <ThemedText themeColor="textSecondary">{run.showRate}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.one, borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.three },
});
