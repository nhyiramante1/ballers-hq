import type { PlayerSummary } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ReliabilityBadge } from '@/components/ui/reliability-badge';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ratingCopy, showsReliabilityMark } from '@/view-models/player';

/**
 * A teammate as seen by someone else.
 *
 * Two things are deliberately absent. The show-rate percentage is gone: a precise
 * figure beside a named friend is a grade, and it invites the squad to rank each
 * other by it. And the reliability mark is positive-only — `showsReliabilityMark`
 * holds that policy and explains it.
 *
 * The skill rating stays. A rating on a player card is ordinary football; a published
 * attendance score about a person is not, which is the distinction the whole decision
 * turned on.
 *
 * The accessibility label follows the same rule rather than leaking the percentage to
 * screen-reader users, who would otherwise get the version sighted users no longer do.
 */
export function PlayerRow({ player }: { player: PlayerSummary }) {
  const theme = useTheme();
  const positions = player.positions.length > 0 ? player.positions.join(' · ').toUpperCase() : 'No position set';
  return (
    <View
      style={[styles.row, { borderColor: theme.border }]}
      accessibilityLabel={`${player.displayName}, ${positions}, ${ratingCopy(player)}`}>
      <View style={styles.copy}>
        <ThemedText type="section">
          {player.displayName}
          {player.jerseyNo === null ? '' : ` #${player.jerseyNo}`}
        </ThemedText>
        <ThemedText themeColor="textSecondary">{positions}</ThemedText>
        <ThemedText type="caption" themeColor="textSecondary">
          {ratingCopy(player)}
        </ThemedText>
      </View>
      {showsReliabilityMark(player.badge) && <ReliabilityBadge badge={player.badge} />}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderBottomWidth: 1, paddingVertical: Spacing.compact }, copy: { flex: 1, gap: Spacing.one } });
