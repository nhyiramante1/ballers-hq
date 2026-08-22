import type { PlayerSummary } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Avatar } from '@/components/ui/avatar';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ratingParts } from '@/view-models/player';

/**
 * One horizontal identity card: a larger face, flexible identity copy in the centre, and
 * the rating anchored at the trailing edge. The middle column absorbs available width, so
 * short names no longer leave half of the card visually unused.
 */
export function RatingCrest({ player }: { player: PlayerSummary }) {
  const theme = useTheme();
  const { value, qualifier } = ratingParts(player);
  const positions = player.positions.length > 0
    ? player.positions.join(' · ').toUpperCase()
    : 'NO POSITION SET';

  return (
    <View
      accessibilityLabel={value === null
        ? `${player.displayName}, rating hidden`
        : `${player.displayName}, rating ${value}${qualifier ? `, ${qualifier}` : ''}`}
      style={[styles.crest, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
      <Avatar displayName={player.displayName} avatarUrl={player.avatarUrl} size="xl" />

      <View style={styles.identity}>
        <ThemedText type="section">{player.displayName}</ThemedText>
        <ThemedText type="caption" themeColor="textSecondary">
          {positions}{player.jerseyNo === null ? '' : ` · #${player.jerseyNo}`}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">{player.matchesPlayed} matches</ThemedText>
        {player.snapHandle && <ThemedText type="small" themeColor="textSecondary">@{player.snapHandle}</ThemedText>}
      </View>

      <View style={styles.numberColumn}>
        <ThemedText
          type="scoreboard"
          themeColor={value === null ? 'textSecondary' : 'text'}
          style={styles.number}>
          {value ?? '—'}
        </ThemedText>
        {qualifier && <ThemedText style={styles.qualifier} themeColor="textSecondary">{qualifier.toUpperCase()}</ThemedText>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  crest: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.three,
  },
  identity: { flex: 1, minWidth: 0, gap: Spacing.one },
  numberColumn: { minWidth: 76, flexShrink: 0, alignItems: 'flex-end', gap: 2, paddingRight: Spacing.one },
  number: {
    minWidth: 68,
    fontVariant: ['tabular-nums'],
    fontSize: 52,
    lineHeight: 64,
    textAlign: 'right',
  },
  qualifier: { fontSize: 9, lineHeight: 11, fontWeight: '800', letterSpacing: 0.6 },
});
