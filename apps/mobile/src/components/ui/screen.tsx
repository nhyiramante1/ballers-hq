import type { PropsWithChildren, ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { BottomTabInset, MaxContentWidth, MinTouchTarget, Radius, Spacing } from '@/constants/theme';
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
  /**
   * **CV-140.** Set by the three routes declared `presentation: 'modal'` in `_layout.tsx`.
   *
   * An iOS sheet does not cover the screen, so the presenting screen's `Screen` stays visible
   * above it — and both render their own chrome. The owner's screenshot of `create` shows two
   * theme toggles, one dimmed behind the sheet and one on it.
   *
   * **A stated fact rather than a route check.** The route knows it is a sheet; `Screen` decides
   * what a sheet should not repeat. `usePathname()` would put route names inside a UI primitive
   * and could not be tested without mocking the router.
   */
  presentedAsModal?: boolean;
}>;

export function Screen({
  children,
  scroll = true,
  scrollEnabled = true,
  pinnedHeader,
  contentStyle,
  presentedAsModal = false,
}: ScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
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
   * **It no longer rides in a row of its own — CV-140, owner's decision 2026-08-26.** The
   * argument above accounted for the *height* this bar costs and not for the ~85% of its width
   * that held nothing: a full-width row containing one right-aligned control, on every screen.
   * The owner asked for that horizontal band back and chose floating over letting the control
   * scroll away, so it stays reachable at all times while content renders underneath it.
   *
   * **Content passing under it is the intent, not a defect.** Screens open with a left-aligned
   * eyebrow and title, so the collision surface is small in practice — but a full-width element
   * at the very top of a screen will slide beneath this button, and that is the trade the
   * decision buys.
   */
  const showsThemeControl = themeReady && themePersists && !presentedAsModal;

  return (
    /*
      **`bottom` is deliberately absent — CV-140, and this is the whole bottom fix.**

      Padding the bottom edge here shrinks the ScrollView's *frame* so it ends above the home
      indicator. Nothing can scroll under the tab bar because the scroll view never reaches it —
      and worse, it double-counts an inset the platform already applies to the content (see the
      ScrollView below). Dropping the edge lets the view span the full height and hands the
      inset back to the one layer that knows the bar's real size.

      `top` stays: the owner asked for the toggle's band back, not for content under the notch.
    */
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.safeArea, { backgroundColor: theme.background }]}>
      {/*
        **A chip, not a banner — owner's call 2026-08-26.**

        This was a full-width amber bar with two lines of copy, pinned above every screen, so the
        entire demo was experienced *underneath* a warning. It cost a permanent band of vertical
        space on all 20 screens and coloured the whole app with the loudest accent in the palette,
        which is the tone reserved for risk — and browsing fictional data is not a risk.

        The disclosure still has to be honest and always present: App Review is entitled to see
        that the demo is fictional, and so is anybody who opens it. So it stays unconditional and
        keeps its wording; it just stops dominating. One line, sized to its text.

        **Left-aligned since CV-140, and the reason it was ever right-aligned is now gone.** It sat
        right so it would line up with the theme control in the row above; that control now floats
        in the top-right corner, so staying right would put the chip directly underneath it. This
        way the two share one line — disclosure left, control right — instead of colliding.

        **Still rendered inside a modal, unlike the theme control.** A duplicated *control* is a
        bug; a duplicated *disclosure* is only untidy, and suppressing it would be a decision about
        what App Review sees. Left for the owner rather than taken here.
      */}
      {mode === 'guest' && (
        <View style={[styles.demoRow, showsThemeControl && styles.rowClearsControl]}>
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
      {/*
        **The pinned header reserves the corner the floating control occupies — CV-140.**
        `match/[id]` lays its header out as `justifyContent: 'space-between'`, which puts the
        status pill hard against the right edge: exactly where the toggle now floats. Content
        sliding under the control is the intent; *chrome* colliding with it is not, so this row
        gives up the corner rather than fighting for it.
      */}
      {pinnedHeader && (
        <View style={[styles.pinned, { backgroundColor: theme.background, borderColor: theme.divider }]}>
          <View style={[styles.pinnedInner, showsThemeControl && styles.rowClearsControl]}>{pinnedHeader}</View>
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
        /*
          **The one path that pays its own safe-area inset — CV-140.**

          `expo-router`'s native tabs document that *"the first scroll view nested inside a native
          tabs screen has automatic content inset adjustment enabled"* on iOS, and that Android
          wraps the screen and applies the bottom inset itself. That adjusts the scroll viewport;
          CV-193's trailing content clearance above is different: it gives the final child enough
          scroll range to move fully above the floating tab bar. A non-scrolling screen has no
          scroll view for either behavior, so it takes only the measured safe-area inset directly.

          A non-scrolling screen has no scroll view for that adjustment to apply to, so it takes
          the inset directly.
        */
        <View style={[styles.fixedContent, { paddingBottom: insets.bottom }]}>{content}</View>
      )}
      {/*
        **Last child and absolutely positioned, so it paints over the content rather than beside
        it.** `pointerEvents="box-none"` on the wrapper matters: the wrapper spans a touch target's
        worth of the top-right corner, and without it that strip would swallow taps aimed at
        whatever scrolled underneath.

        Absolute children do not inherit the parent's safe-area padding, so the wrapper repeats
        the measured top/right insets explicitly. Without that, `top: 0` puts the control back
        under the notch while the rest of the screen starts below it.
      */}
      {showsThemeControl && (
        <View
          pointerEvents="box-none"
          style={[styles.floatingControl, { top: insets.top, right: insets.right + Spacing.three }]}>
          <ThemeToggle />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  // Left-aligned so it shares a line with the floating control instead of sitting under it, and
  // sized to the chip rather than to the screen — the whole point is that it stops being a band.
  demoRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'flex-start',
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
  /**
   * The corner the floating control owns, given up by rows that would otherwise reach into it.
   *
   * `MinTouchTarget` is the control's own width floor, and `Spacing.three` is the inset it floats
   * at — read from the same two constants the control is positioned with, so a change to either
   * cannot move the button without moving the space reserved for it.
   */
  rowClearsControl: { paddingRight: MinTouchTarget + Spacing.three },
  floatingControl: {
    position: 'absolute',
  },
  pinned: { width: '100%', alignItems: 'center', borderBottomWidth: 1 },
  pinnedInner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    gap: Spacing.two,
  },
  // Native-tabs' automatic inset lets the viewport extend behind the translucent bar, but the
  // owner verified on both phone and iPad that it did not leave enough trailing range to reveal
  // the final control. Keep the frame edge-to-edge and reserve the bar inside scrollable content.
  scrollContent: { flexGrow: 1, alignItems: 'center', paddingBottom: BottomTabInset },
  fixedContent: { flex: 1, alignItems: 'center' },
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.four,
    gap: Spacing.three,
  },
});
