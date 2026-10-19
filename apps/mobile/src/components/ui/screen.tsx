import type { PropsWithChildren, ReactNode, Ref } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, type ScrollViewProps, type ViewStyle } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { UpdateReadyBanner } from '@/components/update-ready-banner';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { BottomTabInset, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useExperienceMode } from '@/providers/experience-mode-provider';
import { useThemePreference } from '@/providers/theme-preference-provider';
import { useWideWebLayout } from '@/hooks/use-wide-web-layout';
import { useWideTabBarOwnsTheme } from '@/hooks/wide-tab-bar-context';
import { WEB_CONTEXT_COLUMN_WIDTH, WEB_WIDE_LAYOUT_MAX_WIDTH } from '@/view-models/web-wide-layout';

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
  /**
   * **A screen that is only waiting — owner, 2026-09-22: the theme toggle "appears on the loading
   * screen".** A placeholder has nothing to theme yet, and a control that appears before the page
   * does, then jumps as the real content arrives, reads as a glitch. Stated by the screen, like
   * `presentedAsModal`, rather than inferred here from what the children happen to be.
   */
  placeholder?: boolean;
  /**
   * **Back to the top when what the page shows changes — owner, 2026-09-28 (build 20).** Switching
   * from a 12-member squad to a 4-member one while scrolled down left iOS holding an offset past the
   * end of the shorter content: an empty, white screen until a drag happened to correct it. A page
   * whose content can be swapped wholesale passes a key for what it is showing.
   */
  scrollResetKey?: string;
  /** Scroll handlers a page owns, such as `usePullToRefresh`'s. Passed straight to the ScrollView. */
  scrollRef?: Ref<ScrollView>;
  scrollProps?: Pick<ScrollViewProps, 'onScroll' | 'onScrollBeginDrag' | 'onScrollEndDrag' |
    'onMomentumScrollEnd' | 'onTouchCancel' | 'onContentSizeChange' | 'onLayout' | 'scrollEventThrottle'>;
  /** Optional desktop context rail. It is omitted entirely below the web-wide boundary. */
  wideContext?: ReactNode;
  /** Opts this screen into the desktop shell while preserving narrow web and native layouts. */
  wideLayout?: boolean;
  /**
   * Optional control at the leading edge of the narrow screen's theme row. Keep it compact: this
   * row is shared chrome, not another content section. Wide callers should keep their control in
   * the desktop body instead, where the tab bar already owns the theme control.
   */
  leadingControl?: ReactNode;
}>;

export function Screen({
  children,
  scroll = true,
  scrollEnabled = true,
  pinnedHeader,
  contentStyle,
  presentedAsModal = false,
  placeholder = false,
  scrollResetKey,
  scrollRef,
  scrollProps,
  wideContext,
  wideLayout = false,
  leadingControl,
}: ScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { mode, returnToChoices } = useExperienceMode();
  const { ready: themeReady, persists: themePersists } = useThemePreference();
  const wideWeb = useWideWebLayout();
  const tabBarOwnsTheme = useWideTabBarOwnsTheme();
  /**
   * **CV-123. The phone's only route to the theme control, and it had none.**
   *
   * `ThemeToggle` was mounted in exactly two places: `app-tabs.web.tsx` and `account.tsx`.
   * **React Native never resolves a `.web.tsx` on a device**, so the toggle the owner sees in
   * the browser's top bar does not exist on a phone at all — leaving Profile → Account →
   * APPEARANCE, three levels deep, as the only way to change theme. Owner's decision, 2026-08-24:
   * a shared screen-level control carries it.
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
   * **CV-194 — in the flow, at the top.** Floating traded a narrow right-hand overlap for the
   * full-width band CV-140 removed, and Squad's Manage control proved that overlap was real. The
   * toggle is now the first item in the content column, aligned right. It scrolls away with the
   * page and has no content beneath it to collide with.
   *
   * **The modal suppression remains load-bearing.** An iOS sheet leaves its presenting screen
   * visible behind it. Putting the control in flow changes its layout, not that composition: if
   * a presented sheet also mounted one, the user would still see two theme controls. The route
   * continues to state that it is modal; this primitive continues to suppress the duplicate.
   */
  const showsThemeControl = themeReady && themePersists && !presentedAsModal && !placeholder && !tabBarOwnsTheme;
  const mainContent = (
    <View style={[styles.content, wideWeb && wideLayout && styles.wideMainContent, contentStyle]}>
      {(leadingControl || showsThemeControl) && (
        <View style={styles.screenControlRow}>
          {leadingControl ? <View style={styles.leadingControl}>{leadingControl}</View> : <View />}
          {showsThemeControl && <ThemeToggle />}
        </View>
      )}
      {children}
    </View>
  );
  const content = wideWeb && wideLayout ? (
    <View style={styles.wideContent}>
      <View style={styles.wideMain}>{mainContent}</View>
      {wideContext && <View style={styles.wideContext}>{wideContext}</View>}
    </View>
  ) : mainContent;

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
      {!presentedAsModal && <UpdateReadyBanner />}
      {/*
        **A chip, not a banner — owner's call 2026-08-26.**

        This was a full-width amber bar with two lines of copy, pinned above every screen, so the
        entire demo was experienced *underneath* a warning. It cost a permanent band of vertical
        space on all 20 screens and coloured the whole app with the loudest accent in the palette,
        which is the tone reserved for risk — and browsing fictional data is not a risk.

        The disclosure still has to be honest and always present: App Review is entitled to see
        that the demo is fictional, and so is anybody who opens it. So it stays unconditional and
        keeps its wording; it just stops dominating. One line, sized to its text.

        **Left-aligned since CV-140.** It is sized to its copy rather than stretched into a banner.
        The theme control now precedes it inside scrollable content, so the two no longer share or
        compete for a fixed top row.

        **Still rendered inside a modal, unlike the theme control.** A duplicated *control* is a
        bug; a duplicated *disclosure* is only untidy, and suppressing it would be a decision about
        what App Review sees. Left for the owner rather than taken here.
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
          {/* At wide widths the pinned header spans the same shell as the content below (review of slice 2). */}
          <View style={[styles.pinnedInner, wideWeb && wideLayout && styles.widePinnedInner]}>{pinnedHeader}</View>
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
          // A new key is a new scroll view, starting at the top (`scrollResetKey`).
          key={scrollResetKey}
          ref={scrollRef}
          {...scrollProps}
          scrollEnabled={scrollEnabled}
          showsVerticalScrollIndicator={Platform.OS !== 'web'}
          /**
           * **The keyboard covered the field being typed in — owner, 2026-09-25, "Start a squad"
           * on build 19.** Nothing in the app accounted for the keyboard, so any input in the lower
           * half of a page sat behind it. On iOS this prop adds the keyboard's height to the bottom
           * inset and scrolls the focused field above it (`RCTScrollViewComponentView`
           * `_keyboardWillChangeFrame:`); without it that handler returns immediately. Here rather
           * than per screen because every screen with an input renders through this ScrollView.
           * The native side is in React Native itself, so build 19 already has it.
           */
          automaticallyAdjustKeyboardInsets
          /**
           * **One tap, not two — owner, 2026-09-25.** With the keyboard up, React Native's default
           * (`never`) spent the first tap on any button closing the keyboard, so Search, Create and
           * Save each needed tapping twice. `handled` lets a control that takes the tap have it;
           * tapping empty space still closes the keyboard. Nested scroll views in forms set it too
           * (the crest strips, the kickoff days), because React Native requires it on every scroll
           * view between the control and this one.
           */
          keyboardShouldPersistTaps="handled"
          /**
           * **The bar floats above the home indicator, so its clearance is both — owner, 2026-09-23:**
           * on build 19 the Account button "briefly appears above the bar" while dragging "but it
           * still goes back to being partly behind it when you let go". The reserved range was the
           * bar's own height and nothing for the inset it sits on, leaving the last control roughly
           * a home indicator short; the bounce revealed it and the spring took it away again.
           */
          contentContainerStyle={[styles.scrollContent, { paddingBottom: BottomTabInset + insets.bottom }]}>{content}</ScrollView>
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  // Sized to the chip rather than to the screen — the whole point is that it stops being a band.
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
  screenControlRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  leadingControl: { flex: 1, minWidth: 0 },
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
  // `paddingBottom` is applied at the call site, which is the only place that knows the inset.
  scrollContent: { flexGrow: 1, alignItems: 'center' },
  fixedContent: { flex: 1, alignItems: 'center' },
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.four,
    gap: Spacing.three,
  },
  wideContent: {
    width: '100%',
    maxWidth: WEB_WIDE_LAYOUT_MAX_WIDTH,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.four,
    paddingHorizontal: Spacing.three,
  },
  wideMain: { flex: 1, minWidth: 0 },
  widePinnedInner: { maxWidth: WEB_WIDE_LAYOUT_MAX_WIDTH },
  wideMainContent: { maxWidth: WEB_WIDE_LAYOUT_MAX_WIDTH, paddingHorizontal: 0 },
  wideContext: { width: WEB_CONTEXT_COLUMN_WIDTH, paddingTop: Spacing.four },
});
