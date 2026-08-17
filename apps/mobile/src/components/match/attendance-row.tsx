import type { MatchPlayer } from '@campus-ball/shared/contract';
import type { AttendanceRow as AttendanceRowModel } from '@campus-ball/shared/match-rules';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Avatar } from '@/components/ui/avatar';
import { Spacing } from '@/constants/theme';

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
 */
export function AttendanceRow({ row, disabled = false, onVouch }: {
  row: AttendanceRowModel<MatchPlayer>;
  disabled?: boolean;
  /**
   * Passed only where `row.canVouch` is true — absent, never disabled, on every other row.
   * A disabled control here would advertise a correction path to the one reader who cannot
   * use it, on the row where being marked absent is the thing they would want to fix.
   */
  onVouch?: (() => void) | undefined;
}) {
  return (
    <View accessibilityLabel={`${row.player.displayName}, ${row.label}`} style={styles.row}>
      <Avatar displayName={row.player.displayName} avatarUrl={row.player.avatarUrl} size="sm" />
      <View style={styles.identity}>
        <ThemedText>{row.player.displayName}</ThemedText>
        <ThemedText type="caption" themeColor={row.tone === 'warning' ? 'warning' : 'textSecondary'}>
          {row.label}
        </ThemedText>
      </View>
      {onVouch && (
        <ActionButton label="They were there" tone="secondary" disabled={disabled} onPress={onVouch} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  identity: { flex: 1 },
});
