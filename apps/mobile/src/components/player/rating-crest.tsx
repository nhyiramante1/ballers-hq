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
/**
 * `nameShown` defaults to true — the ordinary placement is the standalone crest on another
 * player's screen, where the name is the heading. On the signed-in profile the jersey above the
 * crest now carries the name and number, so that screen passes false: showing them twice, a row
 * apart, reads as a bug. When hidden, the `#jerseyNo` fragment goes with the name, since the
 * shirt states the number far larger.
 */
export function RatingCrest({ player, nameShown = true }: { player: PlayerSummary; nameShown?: boolean }) {
  const theme = useTheme();
  const { value, qualifier } = ratingParts(player);
  const positions = player.positions.length > 0
    ? player.positions.join(' · ').toUpperCase()
    : 'NO POSITION SET';
  const positionLine = nameShown && player.jerseyNo !== null
    ? `${positions} · #${player.jerseyNo}`
    : positions;

  return (
    <View
      accessibilityLabel={value === null
        ? `${player.displayName}, rating hidden`
        : `${player.displayName}, rating ${value}${qualifier ? `, ${qualifier}` : ''}`}
      style={[styles.crest, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
      <Avatar displayName={player.displayName} avatarUrl={player.avatarUrl} size="xl" />

      <View style={styles.identity}>
        {nameShown && <ThemedText type="section">{player.displayName}</ThemedText>}
        <ThemedText type="caption" themeColor="textSecondary">
          {positionLine}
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
