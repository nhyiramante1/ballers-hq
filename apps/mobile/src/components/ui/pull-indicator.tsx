import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import type { PullStage } from '@/hooks/use-pull-to-refresh';

const COPY: Record<Exclude<PullStage, 'idle'>, string> = {
  pulling: 'Pull further to refresh',
  armed: 'Release to refresh',
  refreshing: 'Refreshing…',
};

/** The line a deliberate pull reads while it happens; nothing at rest. */
export function PullIndicator({ stage }: { stage: PullStage }) {
  if (stage === 'idle') return null;
  return (
    <View style={styles.row} accessibilityLiveRegion="polite">
      <ThemedText type="small" themeColor={stage === 'pulling' ? 'textSecondary' : 'primary'}>{COPY[stage]}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', paddingVertical: Spacing.one },
});
