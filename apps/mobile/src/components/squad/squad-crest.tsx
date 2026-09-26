import { CREST_COLOUR_HEX, SQUAD_CREST, CREST_COLOUR, type CrestColour, type SquadCrest } from '@campus-ball/shared';
import type { SquadCrestChoice } from '@campus-ball/shared/contract';
import { initialsFor } from '@campus-ball/shared/avatar';
import { crestPlate, crestShowcase } from '@campus-ball/shared/squad';
import { Image } from 'expo-image';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import ballRoundPrimary from '@/assets/images/crest/ball-round-primary.webp';
import ballRoundSecondary from '@/assets/images/crest/ball-round-secondary.webp';
import boltPrimary from '@/assets/images/crest/bolt-primary.webp';
import boltSecondary from '@/assets/images/crest/bolt-secondary.webp';
import bootsCrossedPrimary from '@/assets/images/crest/boots-crossed-primary.webp';
import bootsCrossedSecondary from '@/assets/images/crest/boots-crossed-secondary.webp';
import bullPrimary from '@/assets/images/crest/bull-primary.webp';
import bullSecondary from '@/assets/images/crest/bull-secondary.webp';
import crownPrimary from '@/assets/images/crest/crown-primary.webp';
import crownSecondary from '@/assets/images/crest/crown-secondary.webp';
import eaglePrimary from '@/assets/images/crest/eagle-primary.webp';
import eagleSecondary from '@/assets/images/crest/eagle-secondary.webp';
import flamePrimary from '@/assets/images/crest/flame-primary.webp';
import flameSecondary from '@/assets/images/crest/flame-secondary.webp';
import lionPrimary from '@/assets/images/crest/lion-primary.webp';
import lionSecondary from '@/assets/images/crest/lion-secondary.webp';
import shieldSplitPrimary from '@/assets/images/crest/shield-split-primary.webp';
import shieldSplitSecondary from '@/assets/images/crest/shield-split-secondary.webp';
import shieldStripesPrimary from '@/assets/images/crest/shield-stripes-primary.webp';
import shieldStripesSecondary from '@/assets/images/crest/shield-stripes-secondary.webp';
import starPrimary from '@/assets/images/crest/star-primary.webp';
import starSecondary from '@/assets/images/crest/star-secondary.webp';
import wolfPrimary from '@/assets/images/crest/wolf-primary.webp';
import wolfSecondary from '@/assets/images/crest/wolf-secondary.webp';

/**
 * **Two layers per crest, tinted at render time.**
 *
 * Each emblem ships as a pair of alpha masks split from one drawing, cropped to a shared bounding
 * box so they stay registered when stacked. `tintColor` flattens whatever it touches, which costs
 * nothing here — the artwork is deliberately flat, so there is no shading to lose. That is what
 * lets twelve shapes and eleven colours cover 132 combinations from 24 small files instead of
 * generating one image per combination.
 */
const CREST_ART: Record<SquadCrest, { primary: unknown; secondary: unknown }> = {
  'shield-stripes': { primary: shieldStripesPrimary, secondary: shieldStripesSecondary },
  'ball-round': { primary: ballRoundPrimary, secondary: ballRoundSecondary },
  'boots-crossed': { primary: bootsCrossedPrimary, secondary: bootsCrossedSecondary },
  lion: { primary: lionPrimary, secondary: lionSecondary },
  eagle: { primary: eaglePrimary, secondary: eagleSecondary },
  flame: { primary: flamePrimary, secondary: flameSecondary },
  'shield-split': { primary: shieldSplitPrimary, secondary: shieldSplitSecondary },
  crown: { primary: crownPrimary, secondary: crownSecondary },
  bull: { primary: bullPrimary, secondary: bullSecondary },
  bolt: { primary: boltPrimary, secondary: boltSecondary },
  star: { primary: starPrimary, secondary: starSecondary },
  wolf: { primary: wolfPrimary, secondary: wolfSecondary },
};

/**
 * A squad's crest, or its initials when it has none.
 *
 * **Initials are the honest fallback and always will be**, because a crest is optional at every
 * point — squads made before this feature have none, and creating one never required choosing.
 * Falling back to a default crest would give every one of those squads the same identity and imply
 * a choice nobody made.
 */
export function SquadCrestMark({ name, crest, size = 40 }: {
  name: string;
  crest: SquadCrestChoice | null;
  size?: number;
}) {
  const theme = useTheme();
  if (crest === null) {
    return (
      <View
        aria-hidden
        style={[styles.fallback, {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: theme.backgroundSelected,
          borderColor: theme.border,
        }]}>
        <ThemedText type="smallBold" themeColor="textSecondary">{initialsFor(name)}</ThemedText>
      </View>
    );
  }
  const art = CREST_ART[crest.id];
  /**
   * **The plate is what lets the palette be saturated** — see `crestPlate`. Without it, every
   * colour had to survive both theme backgrounds on its own, which is what flattened the palette
   * into mid-tones and made pure white and pure black unusable. Inset so the emblem sits *on* the
   * plate rather than bleeding off its edge, which is what makes it read as a badge.
   */
  const plate = crestPlate(crest.primary);
  return (
    <View
      aria-hidden
      style={[styles.plate, {
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: plate,
        borderColor: theme.border,
      }]}>
      <View style={{ width: size * 0.72, height: size * 0.72 }}>
        <Image
          source={art.secondary as never}
          style={styles.layer}
          contentFit="contain"
          tintColor={CREST_COLOUR_HEX[crest.secondary]}
        />
        <Image
          source={art.primary as never}
          style={styles.layer}
          contentFit="contain"
          tintColor={CREST_COLOUR_HEX[crest.primary]}
        />
      </View>
    </View>
  );
}

/**
 * The value produced when somebody chooses another shape.
 *
 * A showcase pair means the colour rows have not changed the visible preset, so choosing a new
 * shape should still give exactly the pair its gallery cell advertises. Once either colour differs
 * from the current shape's showcase, the pair is customized and follows the person to the next
 * shape. This stays stateless deliberately: returning both rows to the exact preset is visually
 * indistinguishable from never changing them, and that narrow ambiguity is cheaper than hidden
 * interaction state that must be reset across both the create and manage forms.
 */
export function crestAfterShapeChoice(
  value: SquadCrestChoice | null,
  id: SquadCrest,
  index: number,
): SquadCrestChoice {
  const nextShowcase = crestShowcase(index);
  if (value === null) return { id, ...nextShowcase };

  const currentIndex = SQUAD_CREST.indexOf(value.id);
  const currentShowcase = crestShowcase(currentIndex);
  const coloursWereCustomized =
    value.primary !== currentShowcase.primary || value.secondary !== currentShowcase.secondary;

  return coloursWereCustomized
    ? { id, primary: value.primary, secondary: value.secondary }
    : { id, ...nextShowcase };
}

/**
 * Choosing a crest: a shape, then two colours.
 *
 * **The preview is the whole design.** A curated palette guarantees every colour is legible on
 * both themes, but it cannot stop somebody pairing two that are legible and yet awful together —
 * so rather than forbidding combinations by rule, the chosen crest is drawn large above the
 * controls and updates on every tap. The person deciding sees exactly what a squadmate will.
 *
 * **Skippable by construction**, since `value` may be null and nothing here is required. Creating a
 * squad must never wait on picking a colour.
 */
export function SquadCrestPicker({ name, value, onChange, disabled = false }: {
  name: string;
  value: SquadCrestChoice | null;
  onChange: (next: SquadCrestChoice | null) => void;
  disabled?: boolean;
}) {
  const theme = useTheme();
  /**
   * **The strip is a gallery of ready-made crests, and it stays one — owner-reported 2026-08-26.**
   *
   * It first drew all twelve shapes in a single pair, so the opening view was twelve red badges:
   * that answers *"what shapes are there"* and hides the larger half, since thirteen colours in
   * either slot is 156 combinations and none were visible until you had already committed.
   *
   * **The first fix then threw the gallery away the instant it was used.** Cells showed their own
   * pairs only while `value` was null, so the first tap repainted all eleven others in whatever
   * you had just picked — *"it resets all the other badges to that pair of colours instead of
   * displaying the options like it did before I clicked"*. The reasoning behind that (once you
   * have colours, you are comparing shapes in *your* colours) describes a real question, but it is
   * the second question, and answering it early destroys the answer to the first one. The sampler
   * is worth more than the comparison, and the large live preview above already answers the
   * comparison properly.
   *
   * So: **an unselected cell always wears its own pair, and the selected cell always wears
   * yours.** Tapping an untouched preset gives exactly what the new cell shows, which keeps the
   * gallery honest. Once either colour row differs from that preset, the customized pair follows
   * across shape changes instead of being discarded — see `crestAfterShapeChoice`.
   */
  const cellFor = (id: SquadCrest, index: number): SquadCrestChoice =>
    value !== null && value.id === id
      ? { id, primary: value.primary, secondary: value.secondary }
      : { id, ...crestShowcase(index) };

  return (
    <View style={styles.picker}>
      <View style={styles.previewRow}>
        <SquadCrestMark name={name} crest={value} size={64} />
        <View style={styles.previewCopy}>
          <ThemedText type="smallBold">{value === null ? 'No crest' : 'Squad crest'}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {value === null ? 'Your squad shows its initials.' : 'Tap a shape, then two colours.'}
          </ThemedText>
        </View>
        {value !== null && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Remove the crest and use initials"
            disabled={disabled}
            onPress={() => onChange(null)}>
            <ThemedText type="smallBold" themeColor="primary">Clear</ThemedText>
          </Pressable>
        )}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.strip}>
        {SQUAD_CREST.map((id, index) => {
          const selected = value?.id === id;
          const cell = cellFor(id, index);
          return (
            <Pressable
              key={id}
              accessibilityRole="button"
              accessibilityLabel={`Choose the ${id.replace(/-/g, ' ')} crest`}
              accessibilityState={{ selected }}
              disabled={disabled}
              onPress={() => onChange(crestAfterShapeChoice(value, id, index))}
              style={[styles.shapeCell, {
                borderColor: selected ? theme.primary : theme.border,
                backgroundColor: selected ? theme.backgroundSelected : 'transparent',
              }]}>
              <SquadCrestMark name={name} crest={cell} size={34} />
            </Pressable>
          );
        })}
      </ScrollView>

      {value !== null && (['primary', 'secondary'] as const).map((slot) => (
        <View key={slot} style={styles.colourRow}>
          <ThemedText type="caption" themeColor="textSecondary">
            {slot === 'primary' ? 'MAIN COLOUR' : 'ACCENT COLOUR'}
          </ThemedText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.strip}>
            {CREST_COLOUR.map((colour) => {
              const selected = value[slot] === colour;
              return (
                <Pressable
                  key={colour}
                  accessibilityRole="button"
                  accessibilityLabel={`${slot === 'primary' ? 'Main' : 'Accent'} colour ${colour}`}
                  accessibilityState={{ selected }}
                  disabled={disabled}
                  onPress={() => onChange({ ...value, [slot]: colour as CrestColour })}
                  /*
                    **Every swatch carries a border, not just the selected one.** The border used
                    to be `transparent` at rest, which was survivable while the palette was all
                    mid-tones and stopped being survivable the moment pure white and pure black
                    joined it: an unbordered white swatch is invisible on the light theme and an
                    unbordered black one is invisible on the dark. Selection is shown by the
                    border's *colour*, and the width never changes, so nothing reflows on tap.
                  */
                  style={[styles.swatch, {
                    backgroundColor: CREST_COLOUR_HEX[colour],
                    borderColor: selected ? theme.text : theme.border,
                  }]}
                />
              );
            })}
          </ScrollView>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  plate: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, overflow: 'hidden' },
  layer: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  picker: { gap: Spacing.two },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  previewCopy: { flex: 1, minWidth: 0, gap: 2 },
  strip: { flexDirection: 'row', gap: Spacing.one, paddingVertical: 2 },
  shapeCell: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: Radius.md,
  },
  colourRow: { gap: Spacing.one },
  swatch: { width: 34, height: 34, borderWidth: 2, borderRadius: Radius.pill },
});
