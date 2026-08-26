import type { PropsWithChildren, ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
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
      {/*
        **A chip, not a banner — owner's call 2026-08-26.**

        This was a full-width amber bar with two lines of copy, pinned above every screen, so the
        entire demo was experienced *underneath* a warning. It cost a permanent band of vertical
        space on all 20 screens and coloured the whole app with the loudest accent in the palette,
        which is the tone reserved for risk — and browsing fictional data is not a risk.

        The disclosure still has to be honest and always present: App Review is entitled to see
        that the demo is fictional, and so is anybody who opens it. So it stays unconditional and
        keeps its wording; it just stops dominating. One line, sized to its text, right-aligned
        beside the theme control rather than above it — the same row, so the chrome above the
        content is one bar's worth instead of two.
      */}
      {mode === 'guest' && (
        <View style={styles.demoRow}>
          <View style={[styles.demoChip, { backgroundColor: theme.warning }]}>
            <ThemedText type="caption" style={{ color: theme.onWarning }}>DEMO · FICTIONAL DATA</ThemedText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Use a real account"
              hitSlop={8}
              onPress={returnToChoices}>
              <ThemedText type="caption" style={[styles.demoExit, { color: theme.onWarning }]}>EXIT</ThemedText>
            </Pressable>
          </View>
        </View>
      )}
      {pinnedHeader && (
        <View style={[styles.pinned, { backgroundColor: theme.background, borderColor: theme.divider }]}>
          <View style={styles.pinnedInner}>{pinnedHeader}</View>
        </View>
      )}
      {/*
        **`showsVerticalScrollIndicator` is a layout fix on web, not a cosmetic choice — owner
        reported the pinned card "misaligned with the scrollable card below it".**

        `pinnedHeader` is a sibling of this ScrollView, so `pinnedInner` centres its 460pt column
        inside the *full* screen width while `content` centres the same column inside the
        ScrollView's width **minus the scrollbar**. A 15pt scrollbar at a 484pt viewport puts the
        two columns 7.5pt apart, and the pinned card visibly fails to line up with everything
        under it. Nothing is wrong with either measurement; they are just measured against
        different boxes.

        On web, react-native-web implements this prop by removing the scrollbar from layout
        entirely, so both columns measure against the same width. Kept on for native, where the
        scroll indicator is an overlay that never occupied layout width and so never caused this
        — hiding it there would give up a real affordance to fix a bug that platform does not
        have.
      */}
      {scroll ? (
        <ScrollView
          scrollEnabled={scrollEnabled}
          showsVerticalScrollIndicator={Platform.OS !== 'web'}
          contentContainerStyle={styles.scrollContent}>{content}</ScrollView>
      ) : (
        <View style={styles.fixedContent}>{content}</View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  // Right-aligned in its own row so it lines up with the theme control above it, and sized to
  // the chip rather than to the screen — the whole point is that it stops being a band.
  demoRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.one,
  },
  demoChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    borderRadius: Radius.pill,
  },
  // Underlined rather than boxed: it has to read as tappable inside a chip too small for a
  // second control to sit in without crowding the label it belongs to.
  demoExit: { textDecorationLine: 'underline' },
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
