import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function FeedbackEntry({ placement }: { placement: 'profile' | 'home' }) {
  const theme = useTheme();
  const profile = placement === 'profile';

  return (
    <Pressable
      testID={`${placement}-feedback`}
      accessibilityRole="link"
      accessibilityLabel="Send feedback"
      accessibilityHint={profile ? 'Found a bug or have an idea? Tell us.' : 'Something off or missing?'}
      onPress={() => router.push('/feedback')}
      style={({ pressed }) => [
        styles.entry,
        profile && [styles.profile, { backgroundColor: theme.backgroundElement, borderColor: theme.border }],
        pressed && { backgroundColor: theme.backgroundSelected },
      ]}>
      {profile ? <>
        <View style={styles.copy}>
          <ThemedText type="label" themeColor="primary">Send feedback</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">Found a bug or have an idea? Tell us.</ThemedText>
        </View>
        <ThemedText themeColor="primary" accessibilityElementsHidden importantForAccessibility="no">›</ThemedText>
      </> : <ThemedText type="small" themeColor="textSecondary">
        Something off or missing? <ThemedText type="small" themeColor="primary">Send feedback ›</ThemedText>
      </ThemedText>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  entry: { minHeight: MinTouchTarget, flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  profile: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.compact },
  copy: { flex: 1, minWidth: 0, gap: Spacing.one },
});
