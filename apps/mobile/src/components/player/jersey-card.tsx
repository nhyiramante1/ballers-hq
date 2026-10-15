import type { PlayerSummary } from '@campus-ball/shared/contract';
import { Image } from 'expo-image';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useThemePreference } from '@/providers/theme-preference-provider';
import { jerseyFace, jerseyNameFontUnits } from '@/view-models/jersey';
import jerseyCaseDark from '@/assets/images/jersey-case-dark.webp';
import jerseyCaseLight from '@/assets/images/jersey-case-light.webp';

/**
 * The player's shirt, hung in a case, as the first thing on their card.
 *
 * **Two treatments, one per resolved theme — the owner's choice from the comparison pass.**
 * In dark the case dissolves into the near-black page (the "floating panel"): full-bleed, no
 * border, the artwork's own black surround doing the blending. In light a dark case on a pale
 * screen cannot dissolve, so it is owned as an object instead (the "framed card"): inset,
 * rounded, bordered, with a soft shadow. Same render underneath; different edge.
 *
 * **The name and number are live text over a blank render, not baked in.** The artwork's back
 * panel carries no lettering; this positions the name, number and signature as a percentage of
 * the image, matched to the flat red panel measured off the asset. A slight `rotateY`/`rotate`
 * lays the text onto the fabric's plane rather than flat on top of it — the residual of the
 * render's own camera angle, so the letters read as printed rather than pasted.
 *
 * **Everything the shirt shows, the crest below must stop showing.** `RatingCrest` used to head
 * the screen with the name and the `#9` fragment; both move here, so the crest keeps only what a
 * shirt cannot say — the avatar, positions, matches, handle and the rating itself.
 *
 * **`isOwn` is required, not defaulted.** It decides whether the shirt may nudge its owner to
 * finish it, and a default would let a new call site show a squadmate "your shirt" prompts again.
 */
export function JerseyCard({ player, isOwn, width, compact = false }: {
  player: Pick<PlayerSummary, 'displayName' | 'nickname' | 'jerseyNo'>;
  isOwn: boolean;
  width?: number;
  compact?: boolean;
}) {
  const theme = useTheme();
  const { mode } = useThemePreference();
  const face = jerseyFace(player, { isOwn });
  const floating = mode === 'dark';

  // The overlay text needs pixel sizes, and the two treatments render the image at different
  // widths: full-bleed spans the whole screen, inset sits inside the Screen's padding. Derive
  // both from the window width rather than `onLayout` — a ResizeObserver on an aspect-sized box
  // proved unreliable on web, and the geometry here is fully determined without measuring. The
  // Screen caps content at MaxContentWidth and pads it by Spacing.three each side.
  const { width: windowWidth } = useWindowDimensions();
  const contentWidth = Math.min(windowWidth, MaxContentWidth) - Spacing.three * 2;
  const naturalWidth = floating ? contentWidth + Spacing.three * 2 : contentWidth;
  const imageWidth = Math.round(width ?? naturalWidth * JERSEY_SCALE);
  const u = imageWidth / 100; // one percent of the image width, the unit the overlay is written in

  const source = floating ? jerseyCaseDark : jerseyCaseLight;
  const nameFontUnits = jerseyNameFontUnits(face.name);

  const a11yName = face.number === null
    ? `${face.name}'s shirt`
    : `${face.name}'s shirt, number ${face.number}`;

  // Height is derived from the measured width and the asset's aspect ratio, rather than left to
  // `aspectRatio` on the image box — expo-image's web element does not give its parent a height,
  // which collapsed the overlay. onLayout sits on the outer wrapper, whose width is definite on
  // mount and does not wait for the image to decode.
  const stageHeight = imageWidth * (1412 / 1080);

  return (
    // Full-bleed in dark: a negative horizontal margin escapes the Screen's padding so the case
    // reaches the phone's edges and its black surround meets the page black. Inset in light.
    <View style={compact ? undefined : floating ? styles.bleed : styles.inset}>
      <View
        style={[
          styles.stage,
          { width: imageWidth, height: stageHeight },
          floating || compact ? null : [styles.frame, { borderColor: theme.border }],
        ]}
        accessibilityRole="image"
        accessibilityLabel={a11yName}
      >
        <Image
          source={source as never}
          style={styles.image}
          contentFit="contain"
          // The asset is authored for the app's palette; no tint. `transition` off so it does
          // not fade in on every focus of the profile tab.
          transition={0}
        />

        {imageWidth > 0 && (
          <View style={[styles.overlay, { pointerEvents: 'none' }]}>
            <View
              style={[
                styles.group,
                // A slight tilt lays the text onto the fabric's plane. The values are the
                // residual of the render's own camera angle, measured off the asset's light bar.
                { transform: [{ perspective: 700 }, { rotateY: '4deg' }, { rotate: '2.2deg' }] },
              ]}
            >
              {/*
                **Ellipsis before illegibility — owner-reported 2026-08-26.**

                (2026-09-28: sized by `jerseyNameFontUnits` now, not `adjustsFontSizeToFit`, which
                shrank a short name to a fraction of its size on iOS.)

                `minimumFontScale` was `0.6`, so a long nickname shrank to 60% and used every
                pixel of the band rather than truncating. That put the text out where the shirt's
                shoulders curve away and there is no flat fabric left to sit on. Raising the floor
                means the name shrinks a little and then takes the three dots, which is what a
                printed shirt does with a name that will not fit.
              */}
              <ThemedText
                style={[styles.name, { fontSize: nameFontUnits * u, lineHeight: nameFontUnits * 1.15 * u }]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {face.name.toUpperCase()}
              </ThemedText>

              {face.number !== null ? (
                // **Sized against a real shirt, 2026-08-25.** `jerseyNo` is capped at 99 by the
                // contract, so two digits is the widest this ever gets: at this size they span
                // roughly 40% of the image against the 56% the text panel gives, which leaves
                // room rather than relying on a clamp this element deliberately has none of.
                //
                // **Three numbers move together, which is why the digit drifted low.** `lineHeight`
                // is deliberately above `fontSize` so the glyph is not clipped, and *half* that
                // excess sits above the digit as leading. Taking the font from 30 to 34.5 at a
                // fixed 1.33 ratio therefore pushed the digit down by itself, before the taller
                // name pushed it further. Trimming the ratio to ~1.24 buys the height back without
                // going anywhere near the glyph: a 900-weight digit caps around 0.73em, so a
                // 1.24em line box still clears it comfortably.
                //
                // No `numberOfLines`: a shirt number never wraps, and the single-line clamp RN
                // Web applies for it sets `overflow:hidden` on a line box shorter than a 100px+
                // glyph, which sheared the digit top and bottom. The explicit line height is a
                // touch over the font size so the glyph has room instead of being clipped to it.
                <ThemedText
                  style={[
                    styles.number,
                    {
                      fontSize: 33 * u,
                      lineHeight: 41 * u,
                      marginTop: 1.5 * u,
                      /**
                       * **Tracking has to scale with the glyph — owner 2026-08-25: double digits
                       * "look further apart" on the phone than in the preview.** It was a flat
                       * `-1`, an absolute pixel against a font sized in `u`. The bigger the shirt
                       * renders, the less that single pixel does, so the digits drifted apart on
                       * exactly the wider screens where the number is largest. Everything else on
                       * this overlay is expressed in `u`; this was the one measurement that was not.
                       */
                      letterSpacing: -1.2 * u,
                      /**
                       * **Taller than it is wide, which is how a real shirt number is drawn.**
                       * Applied as a transform rather than by raising `fontSize`, because the
                       * width is already right — two digits sit at about 40% of the image against
                       * the 56% the panel gives, and growing the point size would eat that margin.
                       */
                      transform: [{ scaleY: 1.1 }],
                    },
                  ]}>
                  {face.number}
                </ThemedText>
              ) : (
                /**
                 * **The number's slot stays, empty or not — owner 2026-09-25: the signature should
                 * always be at the bottom.** Collapsing it lifted the signature to mid-shirt on
                 * every player without a number. This box matches the number's `marginTop` and
                 * `lineHeight` exactly, so the signature lands in the same place either way; your
                 * own prompt sits where the number will go.
                 */
                <View style={[styles.numberSlot, { height: 41 * u, marginTop: 1.5 * u }]}>
                  {face.prompt !== null && (
                    <>
                      {/* Owner, 2026-09-28: a missing number should look missing, not optional. */}
                      <ThemedText style={[styles.missingNumber, { fontSize: 22 * u, lineHeight: 26 * u }]}>?</ThemedText>
                      <ThemedText style={[styles.hintBig, { fontSize: 3.4 * u }]}>
                        {face.prompt}
                      </ThemedText>
                    </>
                  )}
                </View>
              )}

              {face.signature && (
                // Script faces carry a smaller x-height, so this is sized up from the old italic,
                // with a line height that leaves the descenders' curl room instead of shearing it.
                //
                // Owner 2026-08-25: the signature sat too close under the number. `scaleY` on the
                // digits above pushes their visual base down without changing the layout box they
                // occupy, so the gap needed opening by more than the eye first suggests.
                <ThemedText style={[styles.signature, { fontSize: 5 * u, lineHeight: 6.5 * u, marginTop: 4 * u }]}>
                  {face.signature}
                </ThemedText>
              )}

              {face.number !== null && face.prompt && (
                <ThemedText style={[styles.hint, { fontSize: 2.9 * u, marginTop: 2.2 * u }]}>
                  {face.prompt}
                </ThemedText>
              )}
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

// The cream lettering the reference uses, plus a hard shadow so it reads on the mid-red panel
// without a mask (React Native has no blend modes; a plain text shadow is the whole effect).
const INK = '#efe4cf';

/**
 * **How much of its natural width the shirt takes — owner-reported 2026-08-25 on build 13:
 * "it takes up most of the screen… should be a bit smaller".**
 *
 * At `1` the dark treatment spans the full window, and with the asset's 1412×1080 aspect that is
 * about 60% of a 390×844 screen in height before the crest below it has drawn anything. At `0.85`
 * it is roughly 51%.
 *
 * **One knob on purpose.** Every overlay measurement is written in `u`, one percent of the image
 * width, so the nickname, the number and the signature all follow this without separate tuning —
 * changing this number is the whole adjustment.
 *
 * **The dark treatment still dissolves.** That effect comes from the asset's black surround
 * meeting the page black, not from touching the screen edges, so it survives the card no longer
 * reaching them.
 */
const JERSEY_SCALE = 0.85;

const styles = StyleSheet.create({
  bleed: { marginHorizontal: -Spacing.three, marginTop: -Spacing.two },
  inset: { marginTop: -Spacing.one },
  // The aspect ratio lives on the wrapper, not the image: expo-image's web element does not
  // propagate its own aspectRatio to the parent, which collapsed this box to zero height and
  // took the percentage-positioned overlay down with it. The wrapper owns the height; the image
  // fills it absolutely.
  // Width is set inline from `imageWidth` and the box is centred. It used to be `width: '100%'`,
  // which meant the card always filled its wrapper and the scale below could not shrink it.
  stage: { alignSelf: 'center', position: 'relative', overflow: 'hidden' },
  frame: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    overflow: 'hidden',
  },
  image: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center' },
  group: {
    position: 'absolute',
    top: '27.8%',
    // Width 56% of the image, centred: (100 − 56) / 2 = 22% inset each side. The flat red panel
    // the text sits on spans ~24%–78% of the image, measured off the asset.
    left: '22%',
    width: '56%',
    alignItems: 'center',
  },
  name: {
    /**
     * **Narrower than the group it sits in — owner-reported 2026-08-26.**
     *
     * The group's 56% is measured off the flat red panel the *number* sits on, and the number is
     * low on the shirt where that panel is at its widest. The name is a third of the way up,
     * where the shoulders have already begun to curve away, so the same 56% ran the text out to
     * the edge of the fabric and past the plane it is supposed to be printed on. 82% of the group
     * is about 46% of the image, which keeps the name inside the flat area at the height it is
     * actually drawn.
     */
    width: '82%',
    fontWeight: '900',
    color: INK,
    letterSpacing: 0.5,
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.7)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  numberSlot: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  number: {
    fontWeight: '900',
    color: INK,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
    textShadowColor: 'rgba(0,0,0,0.62)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 5,
  },
  signature: {
    // A real script face — the curl at the bottom of the descenders is the point, which the
    // system italic could not give. Falls back to a system serif/cursive stack until the bundled
    // font registers (see _layout), so it degrades to a slanted face rather than to nothing.
    fontFamily: 'DancingScript',
    color: 'rgba(239,228,207,0.94)',
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.55)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  // A quiet aside, not a label. Sentence case, no tracking, light weight and a soft italic so
  // it reads as a gentle nudge printed on the shirt rather than a shouted instruction — the
  // uppercase, letter-spaced version competed with the name above it.
  hint: {
    fontWeight: '400',
    fontStyle: 'italic',
    color: 'rgba(239,228,207,0.72)',
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  missingNumber: { fontWeight: '900', color: INK, opacity: 0.28, textAlign: 'center' },
  hintBig: {
    fontWeight: '400',
    fontStyle: 'italic',
    color: 'rgba(239,228,207,0.78)',
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
});
