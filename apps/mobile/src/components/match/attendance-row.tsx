import type { MatchPlayer } from '@campus-ball/shared/contract';
import type { AttendanceRow as AttendanceRowModel } from '@campus-ball/shared/match-rules';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Avatar } from '@/components/ui/avatar';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * One person's line in the record of what happened — CV-35.
 *
 * A pure function of its props, like `RosterRow` and `RsvpControl`: the mobile test project
 * has no renderer (CN-15), so any decision made in here would be unreachable to a test. The
 * decision that matters is `row.canVouch`, and it is made in the view model against the
 * shared rule.
 *
 * **No reliability badge, deliberately, and it is the one visible difference from
 * `RosterRow`.** The badge is a summary of every match this person has played; this row is
 * one match, and a mark that may be wrong is exactly what the vouch control is here to
 * correct. Putting the aggregate verdict beside the disputed instance invites reading the
 * badge as evidence for the mark.
 *
 * **The mark is a bordered chip and the correction is its own line, below rather than
 * beside — owner's call, 2026-08-19.** Plain caption text next to a same-sized secondary
 * button read as two peers ("is this a status or a second button?"), which is exactly the
 * ambiguity a status/action pair must not have. A chip reads as a fact; a full-width button
 * underneath it reads as the one thing left to do about that fact.
 */
export function AttendanceRow({ row, disabled = false, onVouch, onUndoVouch }: {
  row: AttendanceRowModel<MatchPlayer>;
  disabled?: boolean;
  /**
   * Passed only where `row.canVouch` is true — absent, never disabled, on every other row.
   * A disabled control here would advertise a correction path to the one reader who cannot
   * use it, on the row where being marked absent is the thing they would want to fix.
   */
  onVouch?: (() => void) | undefined;
  onUndoVouch?: (() => void) | undefined;
}) {
  const theme = useTheme();
  const chipColor = row.tone === 'warning' ? theme.warning : theme.textSecondary;
  return (
    <View accessibilityLabel={`${row.player.displayName}, ${row.label}`} style={styles.container}>
      <View style={styles.row}>
        <Avatar displayName={row.player.displayName} avatarUrl={row.player.avatarUrl} size="sm" />
        <ThemedText style={styles.name}>{row.player.displayName}</ThemedText>
        <View style={[styles.chip, { borderColor: chipColor }]}>
          <ThemedText type="caption" style={{ color: chipColor }}>
            {row.label}
          </ThemedText>
        </View>
      </View>
      {row.vouchedBy && (
        <ThemedText type="caption" style={styles.vouchNote}>
          Vouched by {row.vouchedBy.displayName}
        </ThemedText>
      )}
      {onVouch && (
        <ActionButton
          label="I saw them there"
          tone="secondary"
          disabled={disabled}
          onPress={onVouch}
          style={styles.vouch}
        />
      )}
      {onUndoVouch && (
        <ActionButton
          label="Undo vouch"
          tone="secondary"
          disabled={disabled}
          onPress={onUndoVouch}
          style={styles.vouch}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: Spacing.one },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  name: { flex: 1 },
  chip: {
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.compact,
    paddingVertical: Spacing.half,
  },
  // Indented roughly past the avatar, so the button reads as belonging to this person's
  // row rather than to the list as a whole.
  vouch: { marginLeft: Spacing.five, alignSelf: 'flex-start' },
  vouchNote: { marginLeft: Spacing.five },
});
