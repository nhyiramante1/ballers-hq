import type { MatchPlayer, MatchRole } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Avatar } from '@/components/ui/avatar';
import { ActionButton } from '@/components/ui/action-button';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { roleCopy, viewerOwnsRole } from '@/view-models/match';

/** The role stores an account id; roster row ids are match-local, so join through `userId`. */
export function roleClaimantAvatarUrl(role: MatchRole, players: readonly MatchPlayer[]): string | null {
  if (!role.claimedBy) return null;
  return players.find((player) => player.userId === role.claimedBy?.id)?.avatarUrl ?? null;
}

export function RoleRow({ role, avatarUrl, viewerId, disabled, open, onClaim, onRelease }: { role: MatchRole; avatarUrl: string | null; viewerId: string | null; disabled: boolean; open: boolean; onClaim: () => void; onRelease: () => void }) {
  const theme = useTheme();
  const isViewer = viewerOwnsRole(role, viewerId);
  const missing = open && role.isRequired && !role.claimedBy;
  const copy = roleCopy(role, open);
  return (
    <View style={[styles.row, { borderColor: missing ? theme.warning : theme.border }]} accessibilityLabel={`${role.kind}: ${role.claimedBy?.displayName ?? copy}`}>
      {role.claimedBy && <Avatar displayName={role.claimedBy.displayName} avatarUrl={avatarUrl} size="sm" />}
      <View style={styles.copy}>
        <ThemedText type="label">{role.kind}</ThemedText>
        <ThemedText type="caption" style={missing ? { color: theme.warning } : undefined} themeColor={missing ? undefined : 'textSecondary'}>{copy}</ThemedText>
      </View>
      {/* Hidden rather than merely disabled once the match is closed — a visible "Claim"
          still reads as "you could do this", which is the confusion `roleCopy`'s `Absent`
          exists to remove. Matches the RSVP controls' own rule further down this screen. */}
      {!role.claimedBy && open && <ActionButton label="Claim" tone="secondary" disabled={disabled} onPress={onClaim} />}
      {isViewer && open && <ActionButton label="Release" tone="secondary" disabled={disabled} onPress={onRelease} />}
    </View>
  );
}

const styles = StyleSheet.create({ row: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.two, flexDirection: 'row', alignItems: 'center', gap: Spacing.two }, copy: { flex: 1 } });
