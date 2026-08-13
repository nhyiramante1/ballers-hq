import type { PlayerSummary } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ReliabilityBadge } from '@/components/ui/reliability-badge';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ratingCopy, showRateCopy } from '@/view-models/player';

/**
 * `showBadge` defaults to true so the row carries its own reliability signal wherever
 * it appears. The squad screen turns it off, because there the list is *grouped* by
 * reliability — seven rows each stamped "ALWAYS THERE" under a heading that already
 * says "ALWAYS SHOWS · 7" is noise, and it repeats the section back at the reader.
 */
export function PlayerRow({ player, showBadge = true }: { player: PlayerSummary; showBadge?: boolean }) {
  const theme = useTheme();
  return <View style={[styles.row, { borderColor: theme.border }]} accessibilityLabel={`${player.displayName}, ${ratingCopy(player)}, ${showRateCopy(player.showRate)}`}><View style={styles.copy}><ThemedText type="section">{player.displayName}{player.jerseyNo === null ? '' : ` #${player.jerseyNo}`}</ThemedText><ThemedText themeColor="textSecondary">{player.positions.length > 0 ? player.positions.join(' · ').toUpperCase() : 'No position set'}</ThemedText><ThemedText type="caption" themeColor="textSecondary">{ratingCopy(player)} · {showRateCopy(player.showRate)}</ThemedText></View>{showBadge && <ReliabilityBadge badge={player.badge} />}</View>;
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderBottomWidth: 1, paddingVertical: Spacing.compact }, copy: { flex: 1, gap: Spacing.one } });
