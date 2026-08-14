import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { nextThemePreference, type ThemePreference } from '@/lib/theme-store';
import { useThemePreference } from '@/providers/theme-preference-provider';

/** Spoken. The mark is the affordance; this is what it means. */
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
const MARK = 16;
const RAY = 2;
const SUN_CORE = MARK * 0.58;
/** Four bars crossing the centre give eight visible tips. */
const SUN_RAY_ANGLES = [0, 45, 90, 135];

/**
 * The theme mark, drawn rather than typed.
 *
 * This was `☾` / `☀` / `◐`. Those code points are not reliably present in the default UI
 * font on every platform this runs on, so the control rendered as a missing-glyph box for
 * some readers and as a colour emoji for others — the same button looking like three
 * different things, or like a bug. A symbol whose entire job is to be recognised cannot be
 * one that might not draw.
 *
 * Plain views, so there is no font to fall back and no icon package to add: a filled disc
 * for light, a crescent for dark — a disc with a second disc in the button's own colour
 * clipped over it — and a half-filled ring for following the device, which reads as "some
 * of each" without needing to be recognised as any particular object.
 *
 * `cutout` must be the surface colour behind the mark. It is passed in rather than read
 * here so the crescent cannot drift out of step with whatever the button is sitting on.
 */
function ThemeMark({ preference, color, cutout }: {
  preference: ThemePreference;
  color: string;
  cutout: string;
}) {
  if (preference === 'light') {
    // A bare filled disc was the bug the owner hit: on a light background it reads as a
    // dark blob, i.e. as "dark mode", so tapping it to get dark left them in light. The
    // mark names the state you are *in*, and a disc names nothing. Rays make it a sun.
    return (
      <View style={styles.markBox}>
        {SUN_RAY_ANGLES.map((deg) => (
          <View key={deg} style={[styles.ray, { backgroundColor: color, transform: [{ rotate: `${deg}deg` }] }]} />
        ))}
        <View style={[styles.sunCore, { backgroundColor: color }]} />
      </View>
    );
  }
  if (preference === 'dark') {
    return (
      <View style={[styles.mark, styles.clip, { backgroundColor: color }]}>
        <View style={[styles.mark, styles.crescentCut, { backgroundColor: cutout }]} />
      </View>
    );
  }
  return (
    <View style={[styles.mark, styles.clip, { borderWidth: 1.5, borderColor: color }]}>
      <View style={[styles.halfFill, { backgroundColor: color }]} />
    </View>
  );
}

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
        <ThemeMark preference={preference} color={theme.textSecondary} cutout={theme.backgroundElement} />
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
  mark: { width: MARK, height: MARK, borderRadius: MARK / 2 },
  markBox: { width: MARK, height: MARK, alignItems: 'center', justifyContent: 'center' },
  ray: { position: 'absolute', width: MARK, height: RAY, borderRadius: RAY / 2 },
  sunCore: { width: SUN_CORE, height: SUN_CORE, borderRadius: SUN_CORE / 2 },
  clip: { overflow: 'hidden' },
  // Offset up and right so the bite is taken out of one side rather than centred, which
  // would read as a ring.
  crescentCut: { position: 'absolute', left: MARK * 0.32, top: -MARK * 0.22 },
  halfFill: { position: 'absolute', left: 0, top: 0, bottom: 0, width: MARK / 2 },
});
