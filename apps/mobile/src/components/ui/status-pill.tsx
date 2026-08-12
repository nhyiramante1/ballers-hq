import type { MatchSummary } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const labels: Record<MatchSummary['status'], string> = {
  draft: 'Draft',
  filling: 'Filling',
  locked: 'Match is on',
  at_risk: 'At risk',
  live: 'Live',
  completed: 'Completed',
  settled: 'Settled',
  cancelled: 'Cancelled',
};

export function StatusPill({ status }: { status: MatchSummary['status'] }) {
  const theme = useTheme();
  const warning = status === 'at_risk';
  const positive = status === 'locked' || status === 'live';
  const color = warning ? theme.warning : positive ? theme.primary : theme.textSecondary;

  return (
    <View
      accessibilityLabel={`Match status: ${labels[status]}`}
      style={[styles.pill, { borderColor: color, backgroundColor: theme.backgroundSelected }]}>
      <ThemedText type="caption" style={{ color }}>
        {labels[status]}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.compact,
    paddingVertical: Spacing.one,
  },
});
