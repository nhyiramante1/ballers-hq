import type { PlayerSummary } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ReliabilityBadge } from '@/components/ui/reliability-badge';
import { Spacing } from '@/constants/theme';

export function ProfileHeader({ player }: { player: PlayerSummary }) {
  return <View style={styles.header}><ThemedText type="title">{player.displayName}</ThemedText><ReliabilityBadge badge={player.badge} />{player.snapHandle && <ThemedText themeColor="textSecondary">Snap: {player.snapHandle}</ThemedText>}<ThemedText themeColor="textSecondary">{player.positions.length > 0 ? player.positions.join(' · ').toUpperCase() : 'No positions yet'}{player.jerseyNo === null ? '' : ` · #${player.jerseyNo}`}</ThemedText></View>;
}

const styles = StyleSheet.create({ header: { gap: Spacing.two } });
