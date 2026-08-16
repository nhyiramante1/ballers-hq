import type { MatchPlayer } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Avatar } from '@/components/ui/avatar';
import { ReliabilityBadge } from '@/components/ui/reliability-badge';
import { Spacing } from '@/constants/theme';

/**
 * `onApprove` is passed only for a guest the host may actually approve — the decision is
 * `canApproveGuest`, made by the screen. This component stays a pure function of its
 * props because the mobile test project has no renderer, so any logic placed here would
 * be unreachable to a test. Same reason `RsvpControl` takes `choosing` as a prop.
 */
export function RosterRow({ player, onApprove, disabled = false }: {
  player: MatchPlayer;
  onApprove?: (() => void) | undefined;
  disabled?: boolean;
}) {
  return (
    <View accessibilityLabel={`${player.displayName}, ${player.isVerified ? 'verified' : 'pending guest'}`} style={styles.row}>
      <Avatar displayName={player.displayName} avatarUrl={player.avatarUrl} size="sm" />
      <View style={styles.identity}>
        <ThemedText>{player.displayName}</ThemedText>
        <ThemedText type="caption" themeColor="textSecondary">{player.isVerified ? player.rsvp : 'Pending approval'}</ThemedText>
      </View>
      <ReliabilityBadge badge={player.badge} />
      {onApprove && <ActionButton label="Approve" tone="secondary" disabled={disabled} onPress={onApprove} />}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two }, identity: { flex: 1 } });
