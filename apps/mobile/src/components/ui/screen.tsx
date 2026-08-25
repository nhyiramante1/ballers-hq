import type { PropsWithChildren, ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useExperienceMode } from '@/providers/experience-mode-provider';
import { useThemePreference } from '@/providers/theme-preference-provider';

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
  const { ready: themeReady, persists: themePersists } = useThemePreference();
  const content = <View style={[styles.content, contentStyle]}>{children}</View>;

  /**
   * **CV-123. The phone's only route to the theme control, and it had none.**
   *
   * `ThemeToggle` was mounted in exactly two places: `app-tabs.web.tsx` and `account.tsx`.
   * **React Native never resolves a `.web.tsx` on a device**, so the toggle the owner sees in
   * the browser's top bar does not exist on a phone at all — leaving Profile → Account →
   * APPEARANCE, three levels deep, as the only way to change theme. Owner's decision, 2026-08-24:
   * a persistent header carries it.
   *
   * **Here rather than in `app-tabs.tsx`, and that is a correctness choice, not a style one.**
   * The native tab bar is `NativeTabs` from `expo-router/unstable-native-tabs` — a real platform
   * tab bar with no slot for arbitrary children, and wrapping a native component in a sibling
   * layout is exactly the kind of change that cannot be validated from a worktree that cannot run
   * the app. `Screen` is plain React Native views, is already the shared chrome owner (it renders
   * the guest banner and `pinnedHeader`), and every screen in the app goes through it.
   *
   * **Gated on the toggle actually rendering.** `ThemeToggle` returns `null` when the preference
   * cannot persist, so mounting it unconditionally would reserve a bar of empty chrome on every
   * screen. This is `account.tsx`'s own rule — it hides the whole APPEARANCE section for the same
   * reason, because a stranded label is worse than the missing control it advertises.
   *
   * **Above the guest banner, matching the web bar's ordering** — app chrome first, mode banner
   * beneath it. Deliberately carries the toggle and nothing else: this bar is paid for on all 20
   * screens that use `Screen`, and two of them (`match/[id]`, `rate/[id]`) already stack a
   * `pinnedHeader` under it.
   */
  const showsThemeControl = themeReady && themePersists;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      {showsThemeControl && (
        <View style={styles.appHeader}>
          <ThemeToggle />
        </View>
      )}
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
  // Right-aligned and only as tall as the control, so the bar costs the height of one touch
  // target rather than a padded band. No bottom border: `pinnedHeader` below already draws one
  // where a screen has both, and two rules a few points apart read as a mistake.
  appHeader: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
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
