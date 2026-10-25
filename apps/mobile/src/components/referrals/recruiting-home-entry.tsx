import type { MyProfile } from '@campus-ball/shared/contract';
import { router, useFocusEffect } from 'expo-router';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';
import { useCallback, useRef, type ReactNode } from 'react';
import { startRecruitingDotPulse } from '@/lib/recruiting-dot-pulse';

/** Mounted only while unseen; focus cleanup stops motion off-screen and on disappearance. */
export function RecruitingUnseenDot() {
  const theme = useTheme();
  const pulse = useRef(new Animated.Value(0)).current;
  useFocusEffect(useCallback(() => startRecruitingDotPulse(pulse), [pulse]));
  return <Animated.View testID="recruiting-unseen-dot" pointerEvents="none"
    accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[styles.dot, { backgroundColor: theme.danger, borderColor: theme.backgroundElement,
      opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.6] }),
      transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) }],
    }]} />;
}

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
    {({ pressed }) => <>
      <View testID="recruiting-home-shortcut-surface" pointerEvents="none" style={[styles.surface, {
        borderColor: theme.primary, backgroundColor: pressed ? theme.backgroundSelected : theme.backgroundElement,
      }]} />
      <ThemedText type="caption" themeColor="primary">↺ Win back lateness ›</ThemedText>
      {reward.unseenLateness && <RecruitingUnseenDot />}
    </>}
  </Pressable>;
}
const styles = StyleSheet.create({
  entry: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', minWidth: 44,
    paddingHorizontal: 8 },
  // Paint into existing header whitespace instead of adding another row or shrinking the type.
  surface: { position: 'absolute', left: 0, right: 0, top: -3, bottom: -3, borderWidth: 1, borderRadius: 10 },
  dot: { position: 'absolute', right: -6, top: -9, width: 18, height: 18, borderRadius: 9, borderWidth: 2 },
});
