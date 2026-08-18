import { Pressable, StyleSheet, View, type PressableProps } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * **What each tone means, so a person can learn it — CV-80.**
 *
 * The sweep's first finding was that `secondary` meant two opposite things: the safe retreat
 * (*Back*, *Keep my account*) and *"Cancel this ball"*, which calls a match off for everybody.
 * **A colour that means both cannot be learned.** So the tiers now answer one question each:
 *
 * - `primary` — the thing this screen is for. One per screen, or it stops meaning anything.
 * - `secondary` — **the way out, and only that.** Back, Cancel, Keep my account, Keep the ball on.
 * - `warning` — a serious step that is not irreversible.
 * - `dangerSoft` — **cannot be undone, and the blow is shared and smaller.** Calling a ball off.
 * - `danger` — **cannot be undone, and the blow lands on one identity.** Deleting an account.
 *
 * **`danger` split in two on the owner's call, 2026-08-19.** Cancelling a ball and deleting an
 * account had shared one colour and one meaning ("cannot be undone"), which is true of both but
 * flattens a real difference in what's lost — a match everyone can re-schedule, versus an
 * account with no way back. Same hue, so the tier is still legible as "irreversible"; different
 * weight, so the two consequences stop reading as equal.
 *
 * **`danger` is not "removes something".** `Remove` on `roster-row` looks destructive and is
 * not: it exists to undo a mis-tap and the player can be added back, and its own comment says a
 * second tap would defeat what it is for. **Recolouring by verb rather than by consequence is the
 * mistake a sweep run from a list makes**, and that row is recorded as a non-finding for it.
 */
type ActionButtonProps = PressableProps & {
  label: string;
  tone?: 'primary' | 'secondary' | 'warning' | 'danger' | 'dangerSoft';
};

export function ActionButton({ label, tone = 'primary', disabled, style, ...props }: ActionButtonProps) {
  const theme = useTheme();
  const backgroundColor =
    tone === 'primary' ? theme.primary
      : tone === 'danger' ? theme.danger
        : tone === 'dangerSoft' ? theme.dangerSoft
          : tone === 'warning' ? theme.warning
            : theme.backgroundSelected;
  /**
   * Each accent's real `on*` partner, not `theme.background` for all of them. The prior version
   * used `theme.background` as a stand-in and it happened to read correctly, because in dark
   * mode every `on*` token equals `background` (`#0f1612`) and in light mode they are all a
   * near-white a couple of points apart — coincidence, not a pairing. `dangerSoft` breaks that
   * coincidence outright (its own `on*` differs from `background` in both modes), and reviewed
   * as CV-80 finding 1: the stand-in already meant `onWarning`/`onDanger` had zero consumers.
   */
  const color =
    tone === 'secondary' ? theme.text
      : tone === 'primary' ? theme.onPrimary
        : tone === 'danger' ? theme.onDanger
          : tone === 'dangerSoft' ? theme.onDangerSoft
            : theme.onWarning;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      style={(state) => [
        styles.button,
        { backgroundColor },
        (state.pressed || disabled) && styles.dimmed,
        typeof style === 'function' ? style(state) : style,
      ]}
      {...props}>
      {/*
        `danger` only, owner's call 2026-08-19: the flat fill read as matte next to
        "Delete my account" specifically. No gradient library is installed and adding one
        rewrites `pnpm-lock.yaml`, which is the owner's call rather than a styling one — so
        this is the cheap version of the same effect, a solid low-opacity cap over the top
        half, not an actual gradient. Pointer-events none: it is paint, not a second control.
      */}
      {tone === 'danger' && <View pointerEvents="none" style={styles.gloss} />}
      <ThemedText type="label" style={{ color }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.compact,
    overflow: 'hidden',
  },
  dimmed: { opacity: 0.58 },
  gloss: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '46%',
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderTopLeftRadius: Radius.md,
    borderTopRightRadius: Radius.md,
  },
});
