import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { Pressable, StyleSheet, View, type PressableProps, type StyleProp, type TextStyle } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * A leading icon for a button — CV-101c.
 *
 * A tri-platform name mapping, same shape `SymbolView` already takes in
 * `components/ui/collapsible.tsx`. Optional, and the button renders identically without it —
 * the icon sits inline before the label inside the existing padding, sized to match the label,
 * so a share button gains its glyph **without growing**. Callers pass the mapping, not the
 * component, so the size and tint stay this file's decision and cannot drift per caller.
 *
 * ```ts
 * icon={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }}
 * ```
 *
 * Typed as `SymbolView`'s own `name` prop rather than loose strings: the platform symbol names
 * are strict unions (`SFSymbol` on iOS, material-symbol names on Android/web), so a `string`
 * mapping does not satisfy the component and a caller could pass a name that does not exist.
 */
export type ActionButtonIcon = SymbolViewProps['name'];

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
  labelStyle?: StyleProp<TextStyle>;
  tone?: 'primary' | 'secondary' | 'warning' | 'danger' | 'dangerSoft';
  icon?: ActionButtonIcon;
  /** Keep a disabled control visually steady when nearby status copy explains why it cannot be pressed. */
  dimWhenDisabled?: boolean;
};

export function ActionButton({
  label,
  labelStyle,
  tone = 'primary',
  icon,
  dimWhenDisabled = true,
  disabled,
  accessibilityState,
  style,
  ...props
}: ActionButtonProps) {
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

  /**
   * **`secondary` carries a border; the filled tones do not — owner-reported 2026-08-24.**
   *
   * `secondary`'s fill is `backgroundSelected` (`panelRaised`, `#35403b`), which reads as a
   * control against the screen's own `background` (`#0f1612`) and **disappears against a panel**
   * (`backgroundElement`, `#242e29`) — one lightness step apart. CV-103A correctly demoted the
   * demo entrance to `secondary` to stop two primaries competing, but that button sits inside a
   * raised card, so the demotion made it read as plain text rather than as a button.
   *
   * The fix belongs here rather than on that screen: **any** `secondary` on a panel had the same
   * problem, and the surface a button lands on is not something its caller should have to reason
   * about. The border costs the filled tones nothing — they carry their own contrast — so it is
   * scoped to the one tone that needs it.
   */
  const outlined = tone === 'secondary';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ ...accessibilityState, disabled: Boolean(disabled) }}
      disabled={disabled}
      style={(state) => [
        styles.button,
        { backgroundColor },
        outlined && { borderWidth: 1, borderColor: theme.border },
        (state.pressed || (disabled && dimWhenDisabled)) && styles.dimmed,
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
      {/*
        CV-101c. Icon inside the existing padding rather than in a wrapping row that would push
        the label taller — the button keeps `minHeight: 48` and `paddingVertical: Spacing.compact`,
        both unchanged, so the hit target does not grow. Sized to the label's 18pt line-height so
        it sits on the same baseline. Web renders through `@expo-google-fonts/material-symbols`,
        which the mobile package already installs, so the icon appears in preview and on device.
      */}
      {icon && (
        <SymbolView
          name={icon}
          size={16}
          weight="semibold"
          tintColor={color}
        />
      )}
      {/*
        **`textAlign: 'center'` is load-bearing, owner-reported 2026-08-24.** The Pressable's
        `justifyContent`/`alignItems` centre the text *block* within the button, but they say
        nothing about how lines sit inside that block — so a label that wraps ("Remove member" in
        a 128pt column, "Tap again to remove" in the same) rendered its second line hard against
        the block's left edge and read as un-centred. Every previous attempt to fix this by
        adjusting the *column* was fixing the wrong axis: the button was always centred; its
        second line was not.
      */}
      <ThemedText type="label" style={[styles.label, { color }, labelStyle]}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    // Row rather than a stack, so the optional leading icon sits inline before the label
    // WITHOUT pushing content taller — CV-101c's constraint is that the button height must not
    // grow. `alignItems: 'center'` keeps both children on the same baseline.
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.compact,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.compact,
    overflow: 'hidden',
  },
  // `flexShrink` so a long label wraps inside the button's padding rather than pushing the
  // button wider than the column that sized it.
  label: { textAlign: 'center', flexShrink: 1 },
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
