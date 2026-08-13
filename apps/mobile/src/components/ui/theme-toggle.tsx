import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { nextThemePreference, type ThemePreference } from '@/lib/theme-store';
import { useThemePreference } from '@/providers/theme-preference-provider';

const GLYPH: Record<ThemePreference, string> = {
  dark: '☾',
  light: '☀',
  system: '◐',
};

/** Spoken, not shown. The glyph is the affordance; this is what it means. */
const SPOKEN: Record<ThemePreference, string> = {
  dark: 'Dark',
  light: 'Light',
  system: 'Following your device',
};

/**
 * Cycles the theme preference: dark → light → follow device.
 *
 * **It renders nothing when the preference cannot be stored.** `DESIGN_DIRECTION.md`'s
 * standing rule is that a control which silently forgets is worse than no control, and
 * that is why CN-1 shipped the whole mechanism without a control at all. Rather than
 * repeat that judgement as a platform branch, the store reports whether writes survive a
 * restart and this asks. Web persists through `localStorage` today; native falls back to
 * a session-only store, so the toggle stays hidden there until a storage package lands —
 * at which point that adapter reports `persists: true` and the control appears on device
 * with no change here.
 *
 * It also waits for `ready`, so the button never paints one state and immediately swaps
 * to the stored one.
 *
 * Cycling rather than switching because the preference has three values. `system` is the
 * only one that keeps tracking the OS after someone has expressed an opinion, so a
 * two-state switch would strand anyone who wants that.
 */
export function ThemeToggle() {
  const { preference, ready, persists, setPreference } = useThemePreference();
  const theme = useTheme();

  if (!ready || !persists) return null;

  const next = nextThemePreference(preference);

  return (
    <Pressable
      accessibilityRole="button"
      // Both states, because a glyph alone does not say what pressing it does.
      accessibilityLabel={`Theme: ${SPOKEN[preference]}. Activate to switch to ${SPOKEN[next]}.`}
      onPress={() => setPreference(next)}
      style={({ pressed }) => (pressed ? styles.pressed : undefined)}>
      <ThemedView type="backgroundElement" style={styles.button}>
        <ThemedText type="caption" style={{ color: theme.textSecondary }}>
          {GLYPH[preference]}
        </ThemedText>
      </ThemedView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: MinTouchTarget,
    minWidth: MinTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.one,
    borderRadius: Radius.md,
  },
  pressed: { opacity: 0.7 },
});
