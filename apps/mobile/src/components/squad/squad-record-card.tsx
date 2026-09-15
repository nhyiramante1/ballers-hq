import type { SquadResultRecord } from '@campus-ball/shared';
import { StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function SquadRecordCard({ record }: { record: SquadResultRecord }) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
      <ThemedText type="caption" themeColor="primary">SQUAD RECORD</ThemedText>
      <ThemedText type="title">{record.wins}-{record.draws}-{record.losses}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">Wins · Draws · Losses</ThemedText>
      {(record.disputesRaised > 0 || record.unreportedAsHome > 0) && (
        <ThemedText type="caption" themeColor="textSecondary">
          {record.disputesRaised} disputed as away · {record.unreportedAsHome} unreported as home
        </ThemedText>
      )}
    </View>
  );
}
const styles = StyleSheet.create({ card: { gap: Spacing.half, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.three } });
