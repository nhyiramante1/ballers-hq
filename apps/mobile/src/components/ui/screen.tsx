import type { PropsWithChildren, ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useExperienceMode } from '@/providers/experience-mode-provider';

type ScreenProps = PropsWithChildren<{
  scroll?: boolean;
  /** Temporarily false while a child owns a drag gesture. */
  scrollEnabled?: boolean;
  /**
   * Rendered as a sibling of the ScrollView, not inside it, so it stays on screen
   * while `children` scrolls underneath. Keep it short — every pinned pixel is
   * vertical space every screen pays permanently, not just this one.
   */
  pinnedHeader?: ReactNode;
  contentStyle?: ViewStyle;
}>;

export function Screen({ children, scroll = true, scrollEnabled = true, pinnedHeader, contentStyle }: ScreenProps) {
  const theme = useTheme();
  const { mode, returnToChoices } = useExperienceMode();
  const content = <View style={[styles.content, contentStyle]}>{children}</View>;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      {mode === 'guest' && (
        <View style={[styles.demoBar, { backgroundColor: theme.warning }]}>
          <View>
            <ThemedText type="caption" style={{ color: theme.onWarning }}>DEMO APP · FICTIONAL DATA</ThemedText>
            <ThemedText type="small" style={{ color: theme.onWarning }}>Changes reset and never affect real squads.</ThemedText>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Use a real account" onPress={returnToChoices}>
            <ThemedText type="smallBold" style={{ color: theme.onWarning }}>EXIT</ThemedText>
          </Pressable>
        </View>
      )}
      {pinnedHeader && (
        <View style={[styles.pinned, { backgroundColor: theme.background, borderColor: theme.divider }]}>
          <View style={styles.pinnedInner}>{pinnedHeader}</View>
        </View>
      )}
      {scroll ? (
        <ScrollView scrollEnabled={scrollEnabled} contentContainerStyle={styles.scrollContent}>{content}</ScrollView>
      ) : (
        <View style={styles.fixedContent}>{content}</View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  demoBar: {
    width: '100%',
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
    gap: Spacing.two,
  },
  pinned: { width: '100%', alignItems: 'center', borderBottomWidth: 1 },
  pinnedInner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    gap: Spacing.two,
  },
  scrollContent: { flexGrow: 1, alignItems: 'center' },
  fixedContent: { flex: 1, alignItems: 'center' },
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.four,
    gap: Spacing.three,
  },
});
