import type { MatchDetail } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { sideLockProgress } from '@/view-models/lock-progress';
import { moreToLock, turnoutNotes } from '@/view-models/turnout-copy';

export function MatchLockProgress({ match }: { match: MatchDetail }) {
  const theme = useTheme();
  const sides = sideLockProgress(match);
  if (sides !== null) {
    return (
      <View
        accessibilityLabel={`${sides.rows.map((row) => `${row.name} ${row.confirmed} of ${row.needed ?? 'not set'}`).join('. ')}. ${sides.copy}`}
        style={[styles.card, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
        <ThemedText type="label" style={{ color: match.lockedAt !== null ? theme.primary : theme.text }}>{sides.copy}</ThemedText>
        {sides.rows.map((row) => (
          <View key={row.squadId} style={styles.side}>
            <View style={styles.sideRow}>
              <ThemedText type="smallBold" numberOfLines={1} style={styles.sideName}>{row.isViewers ? `★ ${row.name}` : row.name}</ThemedText>
              <ThemedText type="smallBold" style={{ color: theme.primary }}>
                {row.needed === null ? `${row.confirmed} in` : `${row.confirmed} / ${row.needed}`}
              </ThemedText>
            </View>
            <View style={[styles.track, { backgroundColor: theme.backgroundSelected }]}>
              <View style={[styles.fill, {
                width: `${row.needed === null ? 0 : Math.min(100, (row.confirmed / row.needed) * 100)}%`,
                backgroundColor: theme.primary,
              }]} />
            </View>
          </View>
        ))}
      </View>
    );
  }
  const remaining = Math.max(0, match.minPlayers - match.counts.confirmed);
  const percent = Math.min(100, (match.counts.confirmed / match.minPlayers) * 100);
  const locked = match.lockedAt !== null;
  const notes = turnoutNotes(match.counts);
  const stateCopy = locked
    ? 'Match locked'
    : remaining > 0
      ? moreToLock(remaining)
      : 'Threshold reached · required roles still open';

  return (
    <View
      accessibilityLabel={[`${match.counts.confirmed} of ${match.minPlayers} confirmed`, stateCopy, notes].filter(Boolean).join('. ')}
      style={[styles.card, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
      <View style={styles.mainRow}>
        <View style={styles.count}>
          <ThemedText type="scoreboard" style={[styles.confirmed, { color: theme.primary }]}>{match.counts.confirmed}</ThemedText>
          <ThemedText type="caption" themeColor="textSecondary">of {match.minPlayers} confirmed</ThemedText>
        </View>
        <View style={styles.copy}>
          <ThemedText type="label" style={{ color: locked ? theme.primary : theme.text }}>{stateCopy}</ThemedText>
          {notes !== '' && <ThemedText type="small" themeColor="textSecondary">{notes}</ThemedText>}
        </View>
      </View>
      <View style={[styles.track, { backgroundColor: theme.backgroundSelected }]}>
        <View style={[styles.fill, { width: `${percent}%`, backgroundColor: theme.primary }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.two, borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.three },
  mainRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.four },
  count: { minWidth: 108 },
  confirmed: { fontSize: 52, lineHeight: 56 },
  copy: { flex: 1, gap: Spacing.one },
  side: { gap: Spacing.one },
  sideRow: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.two },
  sideName: { flex: 1 },
  track: { height: 8, overflow: 'hidden', borderRadius: Radius.pill },
  fill: { height: 8, borderRadius: Radius.pill },
});
