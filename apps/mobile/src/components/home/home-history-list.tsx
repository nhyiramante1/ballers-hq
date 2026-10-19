import type { MatchSummary } from '@campus-ball/shared/contract';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { MatchRowCompact } from '@/components/ui/match-row-compact';
import { Spacing } from '@/constants/theme';
import { HOME_HISTORY_PAGE_SIZE } from '@/view-models/home-history';

export function HomeHistoryList({ matches }: { matches: readonly MatchSummary[] }) {
  const [visible, setVisible] = useState(HOME_HISTORY_PAGE_SIZE);
  if (matches.length === 0) return null;
  return <View testID="home-history" style={styles.group}>
    <ThemedText type="section">Recent</ThemedText>
    {matches.slice(0, visible).map(match => <View key={match.id} testID={`home-history-${match.id}`}>
      <MatchRowCompact match={match} onPress={() => router.push(`/match/${match.id}` as never)} />
    </View>)}
    {visible < matches.length && <ActionButton label={`Show more · ${matches.length - visible} remaining`} onPress={() => setVisible(count => count + HOME_HISTORY_PAGE_SIZE)} />}
    {visible > HOME_HISTORY_PAGE_SIZE && <ActionButton label="Show less" tone="secondary" onPress={() => setVisible(HOME_HISTORY_PAGE_SIZE)} />}
  </View>;
}
const styles = StyleSheet.create({ group: { gap: Spacing.two } });
