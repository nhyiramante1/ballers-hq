import { arrivalLabel } from '@campus-ball/shared/arrivals';
import type { MatchPlayer, SquadMember } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { RowAction } from '@/components/ui/row-action';
import { Avatar } from '@/components/ui/avatar';
import { ReliabilityBadge } from '@/components/ui/reliability-badge';
import { BlockedMark } from '@/components/player/blocked-mark';
import { SquadRoleMark, squadRoleLabel } from '@/components/player/squad-role-mark';
import { Spacing } from '@/constants/theme';
import { router } from 'expo-router';
import { canViewProfile } from '@campus-ball/shared/match-rules';

/**
 * `onApprove` is passed only for a guest this viewer may actually approve — the decision is
 * `canApproveGuest`, made by the screen. This component stays a pure function of its
 * props because the mobile test project has no renderer, so any logic placed here would
 * be unreachable to a test. Same reason `RsvpControl` takes `choosing` as a prop.
 */
export function RosterRow({ player, squadRole, onApprove, onReject, onRemove, blocked = false, disabled = false }: {
  player: MatchPlayer;
  squadRole?: SquadMember['role'];
  onApprove?: (() => void) | undefined;
  onReject?: (() => void) | undefined;
  /**
   * Passed only for a row the host may actually take back — `canRemovePlayer`, decided by
   * the screen. Absent on every other row rather than present-and-disabled, because the
   * server refuses those outright and a control that cannot work is the dead-control
   * failure this codebase keeps rejecting.
   */
  onRemove?: (() => void) | undefined;
  /**
   * **CV-165b.** Whether the viewer has blocked this player. The roster used to answer this by
   * renaming the row to "Blocked player"; the mask is gone, so the state arrives as a prop and is
   * shown as a mark, exactly as it is in every list.
   */
  blocked?: boolean;
  disabled?: boolean;
}) {
  const roleLabel = squadRoleLabel(squadRole);
  /** Spoken in the container's label — see `PlayerRow` for why a child's own label is not enough. */
  const label = `${player.displayName}${blocked ? ', blocked' : ''}${roleLabel ? `, ${roleLabel}` : ''}, ${player.isVerified ? 'verified' : 'pending guest'}`;
  return (
    <View accessibilityLabel={label} style={styles.row}>
      <Avatar displayName={player.displayName} avatarUrl={player.avatarUrl} size="sm" />
      <View style={styles.identity}>
        <ThemedText numberOfLines={1}>{player.displayName}</ThemedText>
        <ThemedText type="caption" themeColor="textSecondary">{arrivalLabel(player) ?? (player.arrangedArrivalAt && !player.checkedInAt ? 'Coming later · on the bench' : player.isVerified ? player.rsvp : 'Pending approval')}</ThemedText>
      </View>
      {/*
        **One marks row — CV-116, matching `player-row`.** The role mark used to sit inline with
        the name while the reliability badge sat out here, so the two never agreed on a vertical
        position. They say the same kind of thing about a person and now sit together.

        **The founding badge is deliberately absent here**, unlike the squad roster: `MatchPlayer`
        carries no `isFoundingMember` — it is on `PlayerSummary` only — so putting it on a match
        roster needs a contract addition, which is the owner's to grant and has not been asked for.
        Rendering nothing is the honest answer until it is; guessing from `userId` would be a second
        source for a fact the server already owns.
      */}
      <View style={styles.marks}>
        {blocked && <BlockedMark />}

        <SquadRoleMark role={squadRole} />
        <ReliabilityBadge badge={player.badge} />
      </View>
      {/*
        CV-82. **Only for somebody who has an account.** `MatchPlayer.userId` is null for guests
        and host-added names — they have no profile to open, and `/api/players/[id]` would answer
        `not_found`. Absent rather than present-and-disabled, the same rule `onRemove` follows one
        line down: a control that cannot work is the dead-control failure this codebase rejects.
      */}
      {canViewProfile(player) && (
        <RowAction
          label="View profile"
          accessibilityLabel={`View ${player.displayName}'s profile`}
          disabled={disabled}
          onPress={() => router.push(`/player/${player.userId}` as never)}
        />
      )}
      {onApprove && <ActionButton label="Approve" tone="secondary" disabled={disabled} onPress={onApprove} />}
      {onReject && <ActionButton label="Reject" tone="warning" disabled={disabled} onPress={onReject} />}
      {/* No confirmation step, deliberately, and the asymmetry with "call it off" is the
          argument. Cancelling cannot be undone and changes the evening for people who are
          not holding the phone. A host-added player is only a name — removing one is
          recoverable by typing it again — and this control exists to undo a mis-tap, so
          putting a second tap in front of it would defeat what it is for. */}
      {onRemove && <ActionButton label="Remove" tone="secondary" disabled={disabled} onPress={onRemove} />}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  // `minWidth: 0` is the load-bearing half — owner-reported "Marcus Hale" breaking into
  // "Marc / us / Hale". `flex: 1` alone does not let a flex child shrink below its content's
  // intrinsic width, so the row's controls pushed this column narrower than a single word and the
  // text had nowhere to go but mid-word. With both, the column shrinks and the name ellipsises.
  identity: { flex: 1, minWidth: 0 },
  marks: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
});
