import { SymbolView } from 'expo-symbols';
import { router } from 'expo-router';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { MinTouchTarget, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ActionButtonIcon } from '@/components/ui/action-button';

/**
 * The platform's own back glyph. Declared here rather than at each screen so the app cannot end
 * up with two shapes for one idea, which is what fourteen hand-written buttons had already done.
 */
const BACK_GLYPH: ActionButtonIcon = { ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' };

/**
 * Going back, everywhere, as one control — owner's call 2026-08-26.
 *
 * **It was the word "BACK" in a filled button on fourteen screens.** That is the same weight the
 * app gives *Create squad* and *I'm in*, spent on the one control that does the least: leaving.
 * A back affordance is the most conventional thing in a phone app and the least in need of
 * explaining, so it earns a glyph and a hairline, not a slab. The label survives for screen
 * readers, which is where the word was actually doing work.
 *
 * ## `router.back()` is not always available, and the old buttons did not check
 *
 * Every call site called `router.back()` unconditionally. That is fine when you arrived by
 * tapping through the app and **does nothing at all when you did not** — a shared match link
 * opens `match/[id]` as the first and only entry in the history stack, so Back rendered, invited
 * a tap, and sat there. Shared links are a feature this app promotes, so that dead control was on
 * a path people are actively sent down.
 *
 * Falling back to the home route means the control always leads somewhere. `replace` rather than
 * `push`, so a stack that had nothing to pop does not instead grow.
 */
export function BackButton({ onPress, accessibilityLabel = 'Back', style }: {
  /** Overrides the default navigation for a screen that must leave somewhere specific. */
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={8}
      onPress={onPress ?? (() => {
        if (router.canGoBack()) router.back();
        else router.replace('/');
      })}
      style={(state) => [
        styles.button,
        { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        state.pressed && styles.dimmed,
        style,
      ]}>
      <SymbolView name={BACK_GLYPH} size={18} weight="semibold" tintColor={theme.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Square at the minimum legal target: the glyph is small, the thing you tap is not.
  button: {
    width: MinTouchTarget,
    height: MinTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: Radius.md,
  },
  dimmed: { opacity: 0.58 },
});
