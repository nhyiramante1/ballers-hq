import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';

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
 * exactly as `jersey-card.tsx` already renders its shirt art. `manager` stays a drawn circle: it
 * is deliberately plain (see below), so it never needed the asset treatment founder did.
 *
 * **`manager` reads as an icon, not the letter "M" — CV-117, owner-reported.** First tried a
 * briefcase; the owner asked for a person-in-silhouette mark instead, closer to a business-card
 * or ID-badge portrait than a job-object icon. `person.bust.fill` (iOS) / `person` (Android and
 * web, Material Symbols' own name for the same head-and-shoulders bust) is the closest built-in
 * match to the reference the owner pasted — no SF Symbol or Material Symbol depicts a necktie
 * specifically, and the reference itself is a watermarked stock vector that cannot be used as an
 * asset in the app. Still flat, still not gold — see below for why.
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
export type PlayerBadgeKind = 'founder' | 'manager';

const FOUNDER_ACCESSIBILITY_LABEL = 'Founding member';

/**
 * CV-108's, kept here so the manager mark cannot arrive as a second component with its own size
 * and shape. Deliberately flat and drawn, not a matching asset: the two marks say different
 * kinds of thing — one is earned by when you arrived, the other is a job you currently hold —
 * so they must not look alike, and a job badge does not need the weight a photorealistic asset
 * gives the founding mark.
 */
const MANAGER = {
  icon: { ios: 'person.bust.fill', android: 'person', web: 'person' } as const,
  accessibilityLabel: 'Squad manager',
  background: '#cfd8d3',
  border: '#0f1612',
  text: '#16221d',
};

const SIZES = {
  // Owner, 2026-08-24: "make og badge a little bigger" — all three tiers up ~15% from CV-110's
  // originals, same proportions, so the corner mark, the roster mark and the popup hero move
  // together.
  sm: { box: 28, type: 11.5, border: 2 },
  md: { box: 31, type: 13, border: 2 },
  // CV-111. A hero mark that suddenly reads at a different weight than the one on the profile it
  // is announcing would undercut the moment.
  hero: { box: 112, type: 47, border: 5 },
} as const;

export function PlayerBadge({
  kind,
  size = 'sm',
}: {
  kind: PlayerBadgeKind;
  size?: keyof typeof SIZES;
}) {
  const { box, type, border } = SIZES[size];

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
          source={require('@/assets/images/og-badge.webp')}
          style={styles.founderImage}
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
      aria-label={MANAGER.accessibilityLabel}
      style={[
        styles.badge,
        {
          width: box,
          height: box,
          borderRadius: box / 2,
          backgroundColor: MANAGER.background,
          borderColor: MANAGER.border,
          borderWidth: border,
        },
      ]}
    >
      <SymbolView
        name={MANAGER.icon}
        size={type}
        tintColor={MANAGER.text}
        // The mark is announced by the wrapper's label; a second spoken "manager" from the icon
        // itself would make a screen reader say the same fact twice in two vocabularies.
        aria-hidden
      />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  founderImage: { width: '100%', height: '100%' },
});
