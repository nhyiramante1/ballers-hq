import type { PlayerSummary } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const badgeLabels: Record<PlayerSummary['badge'], string> = {
  new: 'New',
  always: 'Always there',
  usually: 'Usually there',
  flaky: 'Flaky',
};

export function ReliabilityBadge({ badge }: { badge: PlayerSummary['badge'] }) {
  const theme = useTheme();
  const color = badge === 'flaky' ? theme.warning : badge === 'always' ? theme.primary : theme.textSecondary;
  return (
    <View
      accessibilityLabel={`Reliability: ${badgeLabels[badge]}`}
      style={[styles.badge, { borderColor: color }]}>
      <ThemedText type="caption" style={{ color }}>
        {badgeLabels[badge]}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
});
