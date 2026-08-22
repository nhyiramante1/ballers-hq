import type { MatchDetail } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function MatchLockProgress({ match }: { match: MatchDetail }) {
  const theme = useTheme();
  const remaining = Math.max(0, match.minPlayers - match.counts.confirmed);
  const percent = Math.min(100, (match.counts.confirmed / match.minPlayers) * 100);
  const locked = match.lockedAt !== null;
  const likely = match.counts.expectedTurnout === null ? null : Math.round(match.counts.expectedTurnout);
  const stateCopy = locked
    ? 'Match locked'
    : remaining > 0
      ? `${remaining} more to lock`
      : 'Threshold reached · required roles still open';

  return (
    <View
      accessibilityLabel={`${match.counts.confirmed} of ${match.minPlayers} confirmed. ${stateCopy}`}
      style={[styles.card, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
      <View style={styles.mainRow}>
        <View style={styles.count}>
          <ThemedText type="scoreboard" style={[styles.confirmed, { color: theme.primary }]}>{match.counts.confirmed}</ThemedText>
          <ThemedText type="caption" themeColor="textSecondary">of {match.minPlayers} confirmed</ThemedText>
        </View>
        <View style={styles.copy}>
          <ThemedText type="label" style={{ color: locked ? theme.primary : theme.text }}>{stateCopy}</ThemedText>
          {likely !== null && <ThemedText type="small" themeColor="textSecondary">~{likely} likely to show</ThemedText>}
          {match.counts.guestsPending > 0 && <ThemedText type="small" themeColor="warning">{match.counts.guestsPending} guest pending</ThemedText>}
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
  track: { height: 8, overflow: 'hidden', borderRadius: Radius.pill },
  fill: { height: 8, borderRadius: Radius.pill },
});
