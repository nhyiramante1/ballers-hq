import { Image, type ImageSource } from 'expo-image';
import { StyleSheet, View, Text } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import founderMark from '@/assets/images/og-badge.webp';
import managerMark from '@/assets/images/manager-badge.webp';

/**
 * A small round badge worn on a player — CV-110.
 *
 * **The primitive, not one badge.** The founding-member mark is the first user; CV-108's manager
 * mark is the second. They share this so a roster row cannot end up with two badge components
 * that drift in size, shape or spoken label.
 *
 * **`founder` is a real asset now, not drawn — owner, 2026-08-24.** Two rounds of fake shading
 * (a flat fill, then layered highlight shapes) still read as UI paint rather than an object, and
 * the second round's own highlight shapes left visible seams — "squareish colours" — where a
 * hard-edged layer met the circular mask. React Native has no path to genuine metal rendering
 * without a native dependency, so the fix is not a third layer: it is a real photograph-quality
 * asset (`assets/images/og-badge.webp`, generated to spec — single gold tone, no gradient bands,
 * transparent background — and trimmed/compressed with `sharp`), rendered through `expo-image`
 * exactly as `jersey-card.tsx` already renders its shirt art.
 *
 * **`manager` is also a real asset now, and it took three tries — CV-126.** A letter "M", then a
 * briefcase, then a built-in person symbol in a pale disc; the owner's actual spec throughout was
 * *"a black suit-with-a-head icon that has transparency to its background"* with **no circle
 * around it**. **A built-in symbol was never going to satisfy that, and substituting one twice
 * rather than asking for the asset after the first miss is the mistake worth recording.** It is
 * now `manager-badge.webp` — a flat silhouette with the collar and tie as real transparent
 * cut-outs — tinted at render time; see `tintColor` below for why that is what removes the disc.
 *
 * **The two marks still must not look alike**, and now they differ in kind rather than degree:
 * the founder mark is a struck gold object, the manager mark a flat monochrome silhouette. One is
 * earned by when you arrived, the other is a job you currently hold.
 *
 * **Why the founding mark was never green.** `DESIGN_DIRECTION.md` gives colour meaning in this
 * app — green is live/action, amber is risk, red is danger. A badge describing *who somebody is*
 * must not wear a *status* colour, or it reads as a state the app is reporting rather than
 * something a person has. Gold belongs to no tier, which is exactly why it was available — and
 * why the generated asset was asked for in gold rather than any app-palette colour.
 *
 * **Sized for the corner of an avatar**, which is the smallest place it appears and therefore the
 * only size worth designing for. `sm` is the corner mark; `md` is for a roster row, where it sits
 * beside a name rather than on a face and can afford a couple more points. `hero` is CV-111's
 * award popup. All three sizes share one ratio (see `SIZES`) so the asset scales down cleanly to
 * every one of them from a single source file rather than needing a per-size export.
 */
export type PlayerBadgeKind = 'founder' | 'recruiter' | 'manager';

const FOUNDER_ACCESSIBILITY_LABEL = 'Founding member';

const MANAGER_ACCESSIBILITY_LABEL = 'Squad manager';

const SIZES = {
  xs: { box: 16 },
  // Owner, 2026-08-24: "make og badge a little bigger" — all three tiers up ~15% from CV-110's
  // originals, same proportions, so the corner mark, the roster mark and the popup hero move
  // together.
  sm: { box: 28 },
  md: { box: 31 },
  // CV-111. A hero mark that suddenly reads at a different weight than the one on the profile it
  // is announcing would undercut the moment.
  hero: { box: 112 },
} as const;

export function PlayerBadge({
  kind,
  size = 'sm',
}: {
  kind: PlayerBadgeKind;
  size?: keyof typeof SIZES;
}) {
  const theme = useTheme();
  const { box } = SIZES[size];
  if (kind === 'recruiter') return <View role="img" aria-label="Recruiter"
    style={{ width: box, height: box, borderRadius: box / 2, backgroundColor: '#e4bc63',
      borderWidth: 1, borderColor: '#916d25', alignItems: 'center', justifyContent: 'center' }}>
    <Text style={{ fontSize: Math.round(box * 0.55), fontWeight: '900', color: '#241d0f' }}>R</Text>
  </View>;

  if (kind === 'founder') {
    return (
      <View
        // Same accessibility shape the drawn version used: the wrapper carries the spoken name,
        // exactly as `jersey-card.tsx`'s stage wraps its own image rather than labelling the
        // `Image` element itself.
        role="img"
        aria-label={FOUNDER_ACCESSIBILITY_LABEL}
        style={{ width: box, height: box }}
      >
        <Image
          source={founderMark as ImageSource}
          style={styles.markImage}
          contentFit="contain"
          // Static asset; nothing to fade in from, and CV-108's manager mark does not transition
          // either — a badge popping in on every render would read as a flicker on a roster list.
          transition={0}
        />
      </View>
    );
  }

  return (
    <View
      role="img"
      aria-label={MANAGER_ACCESSIBILITY_LABEL}
      style={{ width: box, height: box }}
    >
      <Image
        source={managerMark as ImageSource}
        style={styles.markImage}
        contentFit="contain"
        /**
         * **Tinted, not drawn in a fixed colour — and that is what lets the disc go.** The asset
         * is a flat pure-black silhouette with the collar and tie as genuine transparent
         * cut-outs (verified in the alpha channel, not assumed), so recolouring it is a single
         * `tintColor` rather than a second export. Black-on-transparent is correct on the light
         * theme and **invisible on the dark one** — the pale disc the owner asked to remove was,
         * accidentally, the only thing making it visible there. Tinting to `theme.text` gives
         * dark-on-light and light-on-dark from one file, so the disc is no longer load-bearing.
         *
         * Same reasoning `avatar.tsx` uses to stay monochrome instead of shipping per-theme art.
         */
        tintColor={theme.text}
        transition={0}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  markImage: { width: '100%', height: '100%' },
});
