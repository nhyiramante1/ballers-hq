import type { MyProfile } from '@campus-ball/shared/contract';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import type { ReactNode } from 'react';

/** Uses Home's existing profile. The server owns the cross-device seen state. */
export function RecruitingHomeEntry({ profile, fallback = null }: { profile: MyProfile | null; fallback?: ReactNode }) {
  const theme = useTheme();
  const reward = profile?.recruiting;
  if (!reward || reward.latenessLost <= reward.restored) return fallback;
  const remaining = Math.round((reward.latenessLost - reward.restored) * 100) / 100;
  return <Pressable accessibilityRole="button" accessibilityLabel={`Win back lateness points${reward.unseenLateness ? ', new deduction' : ''}`}
    accessibilityHint={`${remaining} day-rating points to win back. Opens your lateness recovery.`}
    hitSlop={14}
    onPress={() => router.push('/recruiting' as never)}
    style={styles.entry}>
        <ThemedText type="caption" themeColor="primary">↺ Win back lateness</ThemedText>
        {reward.unseenLateness && <View testID="recruiting-unseen-dot" accessibilityLabel="New lateness deduction"
          style={[styles.dot, { backgroundColor: theme.danger }]} />}
  </Pressable>;
}
const styles = StyleSheet.create({
  entry: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, minWidth: 44 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
