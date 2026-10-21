import type { PlayerSummary } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Avatar } from '@/components/ui/avatar';
import { PlayerBadge } from '@/components/player/player-badge';
import { ReliabilityBadge } from '@/components/ui/reliability-badge';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { showsFoundingBadge } from '@/view-models/founding-member';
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
export function RatingCrest({
  player,
  nameShown = true,
  detailsShown = true,
  reliabilityShown = false,
}: {
  player: PlayerSummary;
  nameShown?: boolean;
  /** A wide player card moves these facts into its context rail. */
  detailsShown?: boolean;
  reliabilityShown?: boolean;
}) {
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
      style={[styles.crest, reliabilityShown && styles.compactCrest, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
      {/*
        CV-110. Clipped to the avatar's corner rather than placed in the identity column, so the
        mark travels with the face instead of competing with the positions line. The wrapper
        exists only to anchor it — `Avatar` owns its own circle and must not learn about badges.
      */}
      <View>
        <Avatar displayName={player.displayName} avatarUrl={player.avatarUrl} size={reliabilityShown ? 'lg' : 'xl'} />
        {showsFoundingBadge(player) && (
          <View style={styles.badgeSlot}>
            <PlayerBadge kind="founder" />
          </View>
        )}
      </View>

      <View style={styles.identity}>
        {nameShown && <ThemedText type="section">{player.displayName}</ThemedText>}
        {reliabilityShown && <ReliabilityBadge badge={player.badge} compact />}
        <ThemedText type="caption" themeColor="textSecondary">
          {positionLine}
        </ThemedText>
        {detailsShown && <ThemedText type="small" themeColor="textSecondary">{player.matchesPlayed} matches</ThemedText>}
        {detailsShown && player.snapHandle && <ThemedText type="small" themeColor="textSecondary">@{player.snapHandle}</ThemedText>}
      </View>

      <View style={[styles.numberColumn, reliabilityShown && styles.compactNumberColumn]}>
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
  compactCrest: { gap: Spacing.two },
  compactNumberColumn: { minWidth: 76 },
  // Overhangs the edge deliberately: fully inside, an 88pt circle swallows a 20pt mark.
  badgeSlot: { position: 'absolute', right: -2, bottom: -2 },
  numberColumn: { minWidth: 84, flexShrink: 0, alignItems: 'flex-end', gap: 2 },
  number: {
    // The mono face overhangs its measured box on iOS. Keep the breathing room on the Text
    // itself: padding its parent does not stop the final glyph from being clipped first.
    minWidth: 76,
    paddingRight: Spacing.one,
    fontVariant: ['tabular-nums'],
    fontSize: 52,
    textAlign: 'right',
  },
  qualifier: { fontSize: 9, lineHeight: 11, fontWeight: '800', letterSpacing: 0.6 },
});
