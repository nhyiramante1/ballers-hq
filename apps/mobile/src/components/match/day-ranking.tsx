import type { MatchDetail } from '@campus-ball/shared/contract';
import { formatRating100 } from '@campus-ball/shared/rating';
import { StyleSheet, View } from 'react-native';
import { Section } from '@/components/ui/section';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function DayRanking({ rows }: { rows: MatchDetail['dayRanking'] }) {
  const theme = useTheme();
  if (!rows?.length) return null;
  return <Section title="Full ranking">
    <View testID="day-ranking" style={styles.list}>
      {rows.map(row => {
        const value = row.rank === null ? 'Not enough ratings' : row.score === null ? 'Hidden' : formatRating100(row.score, 'ten');
        return <View key={row.matchPlayerId} testID={`day-ranking-${row.matchPlayerId}`}
          accessibilityLabel={`${row.rank === null ? 'Unranked' : `Place ${row.rank}`}, ${row.displayName}${row.isViewer ? ', you' : ''}, ${value}`}
          style={[styles.row, { borderColor: theme.border }, row.isViewer && { backgroundColor: theme.backgroundSelected, borderColor: theme.primary }]}>
          <ThemedText type="smallBold" themeColor={row.isViewer ? 'primary' : 'textSecondary'} style={styles.place}>{row.rank === null ? 'NR' : String(row.rank)}</ThemedText>
          <View style={styles.name}>
            <ThemedText type="smallBold">{row.displayName}{row.isViewer ? ' (you)' : ''}</ThemedText>
            {row.rank === null && <ThemedText type="small" themeColor="textSecondary">Not enough ratings</ThemedText>}
          </View>
          {row.rank !== null && <ThemedText type="smallBold" themeColor={row.score === null ? 'textSecondary' : 'primary'}>{value}</ThemedText>}
        </View>;
      })}
    </View>
  </Section>;
}

const styles = StyleSheet.create({
  list: { gap: Spacing.one },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.two, borderWidth: 1, borderRadius: Radius.md },
  place: { minWidth: 28 }, name: { flex: 1, minWidth: 0 },
});
