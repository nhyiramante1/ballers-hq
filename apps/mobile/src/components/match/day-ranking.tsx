import type { MatchDetail } from '@campus-ball/shared/contract';
import { formatRating100 } from '@campus-ball/shared/rating';
import { StyleSheet, View } from 'react-native';
import { useState } from 'react';
import { Section } from '@/components/ui/section';
import { ActionButton } from '@/components/ui/action-button';
import { ThemedText } from '@/components/themed-text';
import { ViewerStar } from '@/components/ui/viewer-star';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function DayRanking({ rows }: { rows: MatchDetail['dayRanking'] }) {
  const [expanded, setExpanded] = useState(false);
  return <DayRankingContent rows={rows} expanded={expanded} onToggle={() => setExpanded(value => !value)} />;
}

export function DayRankingContent({ rows, expanded, onToggle }: {
  rows: MatchDetail['dayRanking']; expanded: boolean; onToggle: () => void;
}) {
  const theme = useTheme();
  if (!rows?.length) return null;
  const top = rows.filter(row => row.rank !== null).slice(0, 5);
  // An unranked viewer, like every other unranked player, appears only after expanding.
  const own = rows.find(row => row.isViewer && row.rank !== null && !top.some(topRow => topRow.matchPlayerId === row.matchPlayerId));
  const preview = own ? [...top, own] : top;
  const shown = expanded ? rows : preview;
  const collapsible = rows.length > preview.length;
  return <Section title="Full ranking">
    <View testID="day-ranking" style={styles.list}>
      {shown.map(row => {
        const value = row.rank === null ? 'Not enough ratings' : row.score === null ? 'Hidden' : formatRating100(row.score, 'ten');
        return <View key={row.matchPlayerId}>
          {!expanded && own?.matchPlayerId === row.matchPlayerId && <ThemedText testID="day-ranking-gap"
            accessibilityLabel="More players between the top five and your place" themeColor="textSecondary" style={styles.gap}>...</ThemedText>}
          <View testID={`day-ranking-${row.matchPlayerId}`} accessible
            accessibilityLabel={`${row.rank === null ? 'Unranked' : `Place ${row.rank}`}, ${row.displayName}${row.isViewer ? ', you' : ''}, ${value}`}
            style={[styles.row, { borderColor: theme.border }, row.isViewer && { backgroundColor: theme.backgroundSelected, borderColor: theme.primary }]}>
            <ThemedText type="smallBold" themeColor={row.isViewer ? 'primary' : 'textSecondary'} style={styles.place}>{row.rank === null ? 'NR' : String(row.rank)}</ThemedText>
            <View style={styles.name}>
              <View style={styles.nameLine}>
                <ThemedText type="smallBold" style={styles.nameText}>{row.displayName}</ThemedText>
                {row.isViewer && <ViewerStar decorative testID={`day-ranking-you-${row.matchPlayerId}`} />}
              </View>
              {row.rank === null && <ThemedText type="small" themeColor="textSecondary">Not enough ratings</ThemedText>}
            </View>
            {row.rank !== null && <ThemedText type="smallBold" themeColor={row.score === null ? 'textSecondary' : 'primary'}>{value}</ThemedText>}
          </View>
        </View>;
      })}
      {collapsible && <ActionButton label={expanded ? 'Show less' : `Show all ${rows.length}`} tone="secondary"
        aria-expanded={expanded} accessibilityState={{ expanded }} onPress={onToggle} />}
    </View>
  </Section>;
}

const styles = StyleSheet.create({
  list: { gap: Spacing.one },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.two, borderWidth: 1, borderRadius: Radius.md },
  place: { minWidth: 28 }, name: { flex: 1, minWidth: 0 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  nameText: { flexShrink: 1 },
  gap: { textAlign: 'center', paddingVertical: Spacing.half },
});
