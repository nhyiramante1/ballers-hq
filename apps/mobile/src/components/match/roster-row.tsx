import type { MatchPlayer } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Avatar } from '@/components/ui/avatar';
import { ReliabilityBadge } from '@/components/ui/reliability-badge';
import { Spacing } from '@/constants/theme';

export function RosterRow({ player }: { player: MatchPlayer }) {
  return (
    <View accessibilityLabel={`${player.displayName}, ${player.isVerified ? 'verified' : 'pending guest'}`} style={styles.row}>
      <Avatar displayName={player.displayName} avatarUrl={player.avatarUrl} size="sm" />
      <View style={styles.identity}>
        <ThemedText>{player.displayName}</ThemedText>
        <ThemedText type="caption" themeColor="textSecondary">{player.isVerified ? player.rsvp : 'Pending approval'}</ThemedText>
      </View>
      <ReliabilityBadge badge={player.badge} />
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two }, identity: { flex: 1 } });
