import { arrivalLabel as fairArrivalLabel } from '@campus-ball/shared/arrivals';
import type { MatchPlayer, SquadMember } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { RowAction } from '@/components/ui/row-action';
import { arrivalStatusLabel } from '@/view-models/match';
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
export function RosterRow({ player, squadRole, onApprove, onReject, onRemove, blocked = false, disabled = false, now }: {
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
  /**
   * #273. Passed in rather than read here, so every row on a screen judges a promise against the
   * same instant — and so the screen's existing 30-second tick is what moves a label from "On my
   * way · 10 min" to "Said 10 min, 12 min ago" without this component owning a timer.
   */
  now: Date;
}) {
  const roleLabel = squadRoleLabel(squadRole);
  const arrivalLabel = arrivalStatusLabel(player, now);
  /** Spoken in the container's label — see `PlayerRow` for why a child's own label is not enough. */
  const label = `${player.displayName}${blocked ? ', blocked' : ''}${roleLabel ? `, ${roleLabel}` : ''}, ${player.isVerified ? 'verified' : 'pending guest'}${arrivalLabel ? `, ${arrivalLabel}` : ''}`;
  return (
    <View accessibilityLabel={label} style={styles.wrap}>
    <View style={styles.row}>
      <Avatar displayName={player.displayName} avatarUrl={player.avatarUrl} size="sm" />
      <View style={styles.identity}>
        <ThemedText numberOfLines={1}>{player.displayName}</ThemedText>
        <ThemedText type="caption" themeColor="textSecondary">{fairArrivalLabel(player) ?? (player.arrangedArrivalAt && !player.checkedInAt ? 'Coming later · on the bench' : player.isVerified ? player.rsvp : 'Pending approval')}</ThemedText>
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

      {/*
        CV-82. **Only for somebody who has an account.** `MatchPlayer.userId` is null for guests
        and host-added names — they have no profile to open, and `/api/players/[id]` would answer
        `not_found`. Absent rather than present-and-disabled, the same rule `onRemove` follows one
        line down: a control that cannot work is the dead-control failure this codebase rejects.
      */}
      {/*
        **The marks row moved under the action, intact — owner, 2026-10-19.**

        "ALWAYS THERE" is a wide fixed-width mark, and it sat between the name and the action
        where the name was the only thing able to shrink: "Marcus Hale" rendered as "M…" and
        "Theo Brandt" as "Theo Bra…". A name is the one thing on a roster row that has to be
        readable.

        **The whole `marks` container moves, not just the badge.** Splitting it — leaving the role
        mark by the name and sending the badge right — is exactly what CV-116 fixed after the
        owner reported the manager icon and "always there" sitting at different heights, and
        `roster-marks-layout.test.ts` guards it. Relocating the container keeps the two marks in
        one row at one height and still frees the width, so both rules hold.
      */}
      <View style={styles.rightStack}>
        {canViewProfile(player) && (
          <RowAction
            label="View profile"
            accessibilityLabel={`View ${player.displayName}'s profile`}
            disabled={disabled}
            onPress={() => router.push(`/player/${player.userId}` as never)}
          />
        )}
        <View style={styles.marks}>
          {blocked && <BlockedMark />}
          <SquadRoleMark role={squadRole} />
          <ReliabilityBadge badge={player.badge} />
        </View>
      </View>
      {onApprove && <ActionButton label="Approve" tone="secondary" disabled={disabled} onPress={onApprove} />}
      {onReject && <ActionButton label="Reject" tone="warning" disabled={disabled} onPress={onReject} />}
      {/* No confirmation step, deliberately, and the asymmetry with "call it off" is the
          argument. Cancelling cannot be undone and changes the evening for people who are
          not holding the phone. A host-added player is only a name — removing one is
          recoverable by typing it again — and this control exists to undo a mis-tap, so
          putting a second tap in front of it would defeat what it is for. */}
      {onRemove && <ActionButton label="Remove" tone="secondary" disabled={disabled} onPress={onRemove} />}
    </View>
    {/*
      **Its own full-width line, below the row rather than inside the name column — #273.**

      It started in the caption slot, replacing the RSVP word. That slot has only ever held one
      short word ("in", "Pending approval"), and the badges and View profile beside it leave the
      column narrow: "On my way · 10 min" wrapped down five lines and crushed the name to "M…",
      then merely truncated to "ON…" once it was held to one line. **Only visible on the real
      screen** — the text check read the label perfectly in both broken states.

      Shortening the copy was the other way out and the wrong one: the owner's card specifies this
      exact sentence for the squad to read, so the layout gives way instead. Full width also suits
      what it is — the one line on the row that says whether to keep waiting.
    */}
    {arrivalLabel && (
      <ThemedText type="small" themeColor="primary" numberOfLines={1} style={styles.arrival}>
        {arrivalLabel}
      </ThemedText>
    )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 2 },
  /** Indented past the avatar so it reads as this player's line, not the list's. */
  arrival: { marginLeft: 44, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  // `minWidth: 0` is the load-bearing half — owner-reported "Marcus Hale" breaking into
  // "Marc / us / Hale". `flex: 1` alone does not let a flex child shrink below its content's
  // intrinsic width, so the row's controls pushed this column narrower than a single word and the
  // text had nowhere to go but mid-word. With both, the column shrinks and the name ellipsises.
  identity: { flex: 1, minWidth: 0 },
  marks: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  /** Right-aligned so the action and the badge share an edge rather than drifting apart. */
  rightStack: { alignItems: 'flex-end', gap: Spacing.one },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
});
