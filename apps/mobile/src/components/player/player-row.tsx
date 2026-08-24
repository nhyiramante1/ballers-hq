import type { PlayerSummary, SquadMember } from '@campus-ball/shared/contract';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Avatar } from '@/components/ui/avatar';
import { ReliabilityBadge } from '@/components/ui/reliability-badge';
import { SquadRoleMark, squadRoleLabel } from '@/components/player/squad-role-mark';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ratingCopy, showsReliabilityMark, squadShowRateCopy } from '@/view-models/player';

/** A balanced squad tile: identity left, live stats through the middle, actions right. */
export function PlayerRow({ player, squadRole }: { player: PlayerSummary; squadRole?: SquadMember['role'] }) {
  const theme = useTheme();
  const positions = player.positions.length > 0 ? player.positions.join(' · ').toUpperCase() : 'No position set';
  const showRate = squadShowRateCopy(player);
  const showRateValue = showRate.replace(/ show rate$/i, '');
  const roleLabel = squadRoleLabel(squadRole);
  return (
    <View
      style={[styles.row, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}
      accessibilityLabel={`${player.displayName}${roleLabel ? `, ${roleLabel}` : ''}, ${positions}, ${ratingCopy(player)}, ${showRate}`}>
      <Avatar displayName={player.displayName} avatarUrl={player.avatarUrl} size="roster" />
      <View style={styles.copy}>
        <View style={styles.nameRow}>
          <ThemedText style={styles.name}>{player.displayName}</ThemedText>
          <SquadRoleMark role={squadRole} />
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {positions}{player.jerseyNo === null ? '' : ` · #${player.jerseyNo}`}
        </ThemedText>
        <View style={styles.stats}>
          <View style={styles.stat}>
            <ThemedText type="caption" themeColor="textSecondary">Rating</ThemedText>
            <ThemedText type="smallBold">{ratingCopy(player)}</ThemedText>
          </View>
          <View style={styles.stat}>
            <ThemedText type="caption" themeColor="textSecondary">Show rate</ThemedText>
            <ThemedText type="smallBold">{showRateValue}</ThemedText>
          </View>
        </View>
      </View>
      <View style={styles.actions}>
        {showsReliabilityMark(player.badge) && <ReliabilityBadge badge={player.badge} />}
        <ActionButton
          label="View profile"
          tone="secondary"
          style={styles.profileButton}
          onPress={() => router.push(`/player/${player.id}` as never)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 132,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.compact,
  },
  copy: { flex: 1, minWidth: 0, gap: Spacing.half },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  name: { fontSize: 18, lineHeight: 22, fontWeight: '800' },
  stats: { flexDirection: 'row', gap: Spacing.three, marginTop: Spacing.one },
  stat: { flex: 1, minWidth: 0, gap: Spacing.half },
  actions: { minHeight: 96, alignItems: 'flex-end', justifyContent: 'space-between' },
  profileButton: { width: 128, minHeight: 44, paddingHorizontal: Spacing.two, paddingVertical: Spacing.two },
});
