import { arrivalLabel } from '@campus-ball/shared/arrivals';
import type { MatchPlayer } from '@campus-ball/shared/contract';
import type { AttendanceRow as AttendanceRowModel } from '@campus-ball/shared/match-rules';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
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
 */
export function AttendanceRow({ row, disabled = false, onVouch, onUndoVouch, onCorrectArrival, timeZone, onOpenProfile, dayRating }: {
  row: AttendanceRowModel<MatchPlayer>;
  disabled?: boolean;
  /**
   * Passed only where `row.canVouch` is true — absent, never disabled, on every other row.
   * A disabled control here would advertise a correction path to the one reader who cannot
   * use it, on the row where being marked absent is the thing they would want to fix.
   */
  onVouch?: (() => void) | undefined;
  onUndoVouch?: (() => void) | undefined;
  onCorrectArrival?: (() => void) | undefined;
  timeZone?: string;
  onOpenProfile?: (() => void) | undefined;
  dayRating?: number | undefined;
}) {
  const theme = useTheme();
  const chipColor = row.tone === 'warning' ? theme.warning : theme.textSecondary;
  const label = arrivalLabel(row.player) ?? (row.vouchedBy ? `${row.player.attendance === 'late' ? 'Late' : 'Played'} · vouched` : row.label);
  const identity = <>
      <Avatar displayName={row.player.displayName} avatarUrl={row.player.avatarUrl} size="sm" />
      <View style={styles.identity}>
      <View style={styles.nameLine}>
        <ThemedText type="smallBold" numberOfLines={1} style={styles.name}>{row.player.displayName}</ThemedText>
        {dayRating !== undefined && <ThemedText type="caption" themeColor="textSecondary">{dayRating}</ThemedText>}
      </View>
      <View style={[styles.chip, { borderColor: chipColor }]}>
        <ThemedText type="caption" style={{ color: chipColor }}>
          {label}
        </ThemedText>
      </View>
      {row.vouchedBy && row.player.checkedInAt && <ThemedText type="caption" themeColor="textSecondary">{`Arrived at ${new Date(row.player.checkedInAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone })}`}</ThemedText>}
      {row.vouchedBy && <ThemedText type="caption" themeColor="textSecondary">{`Vouched by ${row.vouchedBy.displayName}${row.vouchedBy.at ? ` at ${new Date(row.vouchedBy.at).toLocaleTimeString('en-US', {hour:'numeric',minute:'2-digit'})}` : ''}`}</ThemedText>}
      </View>
    </>;
  return (
    <View style={styles.row}>
      {onOpenProfile ? <Pressable style={styles.profile} accessibilityRole="button"
        accessibilityLabel={`Open ${row.player.displayName}'s profile${dayRating === undefined ? '' : `, rated ${dayRating}`}, ${label}`}
        onPress={onOpenProfile}>{identity}</Pressable>
        : <View style={styles.profile} accessibilityLabel={`${row.player.displayName}, ${label}`}>{identity}</View>}
      {onVouch && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Vouch for ${row.player.displayName}`}
          disabled={disabled}
          accessibilityState={{ disabled }}
          onPress={onVouch}
          style={[styles.action, disabled && styles.pending]}>
          <ThemedText type="small" themeColor="primary">Vouch</ThemedText>
        </Pressable>
      )}
      {onCorrectArrival && <Pressable accessibilityRole="button" accessibilityLabel={`Correct arrival time for ${row.player.displayName}`}
        disabled={disabled} onPress={onCorrectArrival} style={styles.action}><ThemedText type="small" themeColor="primary">Edit time</ThemedText></Pressable>}
      {onUndoVouch && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Undo vouch for ${row.player.displayName}`}
          disabled={disabled}
          accessibilityState={{ disabled }}
          onPress={onUndoVouch}
          style={[styles.action, disabled && styles.pending]}>
          <ThemedText type="small" themeColor="primary">Undo</ThemedText>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, minHeight: 44 },
  identity: { flex: 1, minWidth: 0, gap: Spacing.half },
  profile: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  nameLine: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.one },
  name: { flexShrink: 1 },
  chip: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.compact,
    paddingVertical: Spacing.half,
  },
  action: { paddingVertical: Spacing.one, minHeight: 44, justifyContent: 'center' },
  pending: { opacity: 0.45 },
});
