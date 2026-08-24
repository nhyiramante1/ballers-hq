import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';

/**
 * A small round badge worn on a player — CV-110.
 *
 * **The primitive, not one badge.** The founding-member mark is the first user; CV-108's manager
 * mark is the second. They share this so a roster row cannot end up with two badge components
 * that drift in size, shape or spoken label.
 *
 * **Why the founding mark is not green.** `DESIGN_DIRECTION.md` gives colour meaning in this app —
 * green is live/action, amber is risk, red is danger. A badge describing *who somebody is* must
 * not wear a *status* colour, or it reads as a state the app is reporting rather than something a
 * person has. The owner rejected a green chip on sight; the reason underneath is that it was
 * borrowing a word already in use. Gold belongs to no tier, which is exactly why it is available.
 *
 * **Sized for the corner of an avatar**, which is the smallest place it appears and therefore the
 * only size worth designing for. `sm` is the 20&nbsp;pt corner mark; `md` is for a roster row,
 * where it sits beside a name rather than on a face and can afford two more points.
 */
export type PlayerBadgeKind = 'founder' | 'manager';

const PALETTE: Record<PlayerBadgeKind, {
  label: string;
  accessibilityLabel: string;
  background: string;
  border: string;
  text: string;
}> = {
  /**
   * Brushed gold — the owner's pick from eight designs, 2026-08-24. Rendered as a flat
   * mid-tone rather than a gradient: React Native has no gradient without a native dependency,
   * and at 20pt a gradient is three pixels of ramp nobody can see. The dark ring is what makes
   * it read as an object at that size, not the fill.
   */
  founder: {
    label: 'OG',
    accessibilityLabel: 'Founding member',
    background: '#d8ae3f',
    border: '#0f1612',
    text: '#2a1e05',
  },
  /**
   * CV-108's, defined here so the manager mark cannot arrive as a second component with its own
   * size and shape. Deliberately not gold: the two say different kinds of thing — one is earned
   * by when you arrived, the other is a job you currently hold — so they must not look alike.
   */
  manager: {
    label: 'M',
    accessibilityLabel: 'Squad manager',
    background: '#cfd8d3',
    border: '#0f1612',
    text: '#16221d',
  },
};

const SIZES = {
  sm: { box: 20, type: 8.5, border: 2 },
  md: { box: 22, type: 9.5, border: 2 },
} as const;

export function PlayerBadge({
  kind,
  size = 'sm',
}: {
  kind: PlayerBadgeKind;
  size?: keyof typeof SIZES;
}) {
  const palette = PALETTE[kind];
  const { box, type, border } = SIZES[size];

  return (
    <View
      // `role="img"` with a spoken name rather than a bare decorative View: the badge carries
      // information a sighted reader gets for free, and colour is never the only carrier here —
      // the glyph and this label both say it. DESIGN_DIRECTION rejects colour-only status.
      role="img"
      aria-label={palette.accessibilityLabel}
      style={[
        styles.badge,
        {
          width: box,
          height: box,
          borderRadius: box / 2,
          backgroundColor: palette.background,
          borderColor: palette.border,
          borderWidth: border,
        },
      ]}
    >
      <ThemedText
        style={[styles.label, { fontSize: type, lineHeight: type * 1.15, color: palette.text }]}
        // The mark is announced by the wrapper's label; repeating "OG" after "Founding member"
        // makes a screen reader say the same fact twice in two vocabularies.
        aria-hidden
      >
        {palette.label}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  label: { fontWeight: '900', letterSpacing: 0.2, textAlign: 'center' },
});
