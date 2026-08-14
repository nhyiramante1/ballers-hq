import type { PlayerSummary } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Avatar } from '@/components/ui/avatar';
import { ReliabilityBadge } from '@/components/ui/reliability-badge';
import { Spacing } from '@/constants/theme';

export function ProfileHeader({ player }: { player: PlayerSummary }) {
  return <View style={styles.header}><View style={styles.identity}><Avatar displayName={player.displayName} avatarUrl={player.avatarUrl} size="lg" /><ThemedText type="title">{player.displayName}</ThemedText></View><ReliabilityBadge badge={player.badge} />{player.snapHandle && <ThemedText themeColor="textSecondary">Snap: {player.snapHandle}</ThemedText>}<ThemedText themeColor="textSecondary">{player.positions.length > 0 ? player.positions.join(' · ').toUpperCase() : 'No positions yet'}{player.jerseyNo === null ? '' : ` · #${player.jerseyNo}`}</ThemedText></View>;
}

const styles = StyleSheet.create({
  header: { gap: Spacing.two },
  identity: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
});
