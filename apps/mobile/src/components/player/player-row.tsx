import type { PlayerSummary } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ReliabilityBadge } from '@/components/ui/reliability-badge';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ratingCopy, showRateCopy } from '@/view-models/player';

export function PlayerRow({ player }: { player: PlayerSummary }) {
  const theme = useTheme();
  return <View style={[styles.row, { borderColor: theme.border }]} accessibilityLabel={`${player.displayName}, ${ratingCopy(player)}, ${showRateCopy(player.showRate)}`}><View style={styles.copy}><ThemedText type="section">{player.displayName}{player.jerseyNo === null ? '' : ` #${player.jerseyNo}`}</ThemedText><ThemedText themeColor="textSecondary">{player.positions.length > 0 ? player.positions.join(' · ').toUpperCase() : 'No position set'}</ThemedText><ThemedText type="caption" themeColor="textSecondary">{ratingCopy(player)} · {showRateCopy(player.showRate)}</ThemedText></View><ReliabilityBadge badge={player.badge} /></View>;
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderBottomWidth: 1, paddingVertical: Spacing.compact }, copy: { flex: 1, gap: Spacing.one } });
