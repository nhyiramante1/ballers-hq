import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function StatTile({ label, value }: { label: string; value: string }) {
  const theme = useTheme();
  return <View accessibilityLabel={`${label}: ${value}`} style={[styles.tile, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}><ThemedText type="caption" themeColor="textSecondary">{label}</ThemedText><ThemedText type="section">{value}</ThemedText></View>;
}

const styles = StyleSheet.create({ tile: { flex: 1, minWidth: 140, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.compact, gap: Spacing.one } });
