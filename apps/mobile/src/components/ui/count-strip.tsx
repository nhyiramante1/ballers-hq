import type { MatchCounts } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

function likelyLabel(value: number): string {
  return `~${Math.round(value)} likely`;
}

export function CountStrip({ counts }: { counts: MatchCounts }) {
  const theme = useTheme();
  return (
    <View
      accessibilityLabel={`${counts.confirmed} confirmed${counts.expectedTurnout === null ? '' : `, ${likelyLabel(counts.expectedTurnout)}`}${counts.guestsPending === 0 ? '' : `, ${counts.guestsPending} guests pending`}`}
      style={[styles.container, { borderColor: theme.border }]}>
      <View style={styles.primaryCount}>
        <ThemedText type="scoreboard" style={{ color: theme.primary }}>
          {counts.confirmed}
        </ThemedText>
        <ThemedText type="caption" themeColor="textSecondary">
          Confirmed
        </ThemedText>
      </View>
      <View style={styles.details}>
        {counts.expectedTurnout !== null && (
          <ThemedText type="label">{likelyLabel(counts.expectedTurnout)}</ThemedText>
        )}
        {counts.guestsPending > 0 && (
          <ThemedText type="label" style={{ color: theme.warning }}>
            {counts.guestsPending} {counts.guestsPending === 1 ? 'guest' : 'guests'} pending
          </ThemedText>
        )}
        {counts.checkedIn > 0 && (
          <ThemedText type="caption" themeColor="textSecondary">
            {counts.checkedIn} checked in
          </ThemedText>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.compact,
    gap: Spacing.four,
  },
  primaryCount: { alignItems: 'center', minWidth: 86 },
  details: { flex: 1, gap: Spacing.one },
});
