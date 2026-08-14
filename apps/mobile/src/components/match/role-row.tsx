import type { MatchRole } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Avatar } from '@/components/ui/avatar';
import { ActionButton } from '@/components/ui/action-button';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { viewerOwnsRole } from '@/view-models/match';

export function RoleRow({ role, viewerId, disabled, onClaim, onRelease }: { role: MatchRole; viewerId: string | null; disabled: boolean; onClaim: () => void; onRelease: () => void }) {
  const theme = useTheme();
  const isViewer = viewerOwnsRole(role, viewerId);
  const missing = role.isRequired && !role.claimedBy;
  return (
    <View style={[styles.row, { borderColor: missing ? theme.warning : theme.border }]} accessibilityLabel={`${role.kind}: ${role.claimedBy?.displayName ?? 'unclaimed'}`}>
      {role.claimedBy && <Avatar displayName={role.claimedBy.displayName} avatarUrl={null} size="sm" />}
      <View style={styles.copy}>
        <ThemedText type="label">{role.kind}</ThemedText>
        <ThemedText type="caption" style={missing ? { color: theme.warning } : undefined} themeColor={missing ? undefined : 'textSecondary'}>{role.claimedBy?.displayName ?? (role.isRequired ? 'Required' : 'Open')}</ThemedText>
      </View>
      {!role.claimedBy && <ActionButton label="Claim" tone="secondary" disabled={disabled} onPress={onClaim} />}
      {isViewer && <ActionButton label="Release" tone="secondary" disabled={disabled} onPress={onRelease} />}
    </View>
  );
}

const styles = StyleSheet.create({ row: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.two, flexDirection: 'row', alignItems: 'center', gap: Spacing.two }, copy: { flex: 1 } });
