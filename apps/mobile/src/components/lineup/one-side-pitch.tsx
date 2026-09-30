import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AngledFormationPitch } from '@/components/lineup/angled-formation-pitch';
import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { usePitchStyle } from '@/hooks/use-pitch-style';
import { useTheme } from '@/hooks/use-theme';
import type { PitchStyle } from '@/lib/pitch-style';

const CHOICES: readonly { style: PitchStyle; label: string }[] = [
  { style: 'angled', label: 'Angled' },
  { style: 'flat', label: 'Flat' },
];

type OneSidePitchProps = Omit<ComponentProps<typeof AngledFormationPitch>, 'flat'> & {
  /**
   * The match screen offers the switch; Home's card is itself a button into the match, so it follows
   * the saved choice without a second control nested inside it.
   */
  showToggle?: boolean;
};

/**
 * **One side on the pitch, angled or flat — owner, 2026-09-30.** Whichever the viewer last chose is
 * the default everywhere a single side is drawn; the choice is kept on this device.
 */
export function OneSidePitch({ showToggle = true, ...pitch }: OneSidePitchProps) {
  const [style, setStyle] = usePitchStyle();
  return (
    <View style={styles.wrap}>
      {showToggle && <PitchStyleToggle value={style} onChange={setStyle} />}
      <AngledFormationPitch {...pitch} flat={style === 'flat'} />
    </View>
  );
}

export function PitchStyleToggle({ value, onChange }: { value: PitchStyle; onChange: (next: PitchStyle) => void }) {
  const theme = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Pitch view"
      style={[styles.toggle, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
      {CHOICES.map(({ style, label }) => {
        const selected = value === style;
        return (
          <Pressable
            key={style}
            accessibilityRole="radio"
            accessibilityLabel={`${label} pitch view`}
            accessibilityState={{ checked: selected }}
            aria-checked={selected}
            hitSlop={6}
            onPress={() => onChange(style)}
            style={({ pressed }) => [
              styles.option,
              selected && { backgroundColor: theme.primary },
              pressed && styles.pressed,
            ]}>
            <ThemedText type="smallBold" style={{ color: selected ? theme.onPrimary : theme.textSecondary }}>
              {label}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  toggle: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: Radius.pill,
    padding: 2,
  },
  option: {
    minHeight: MinTouchTarget,
    minWidth: MinTouchTarget,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.three,
  },
  pressed: { opacity: 0.8 },
});
