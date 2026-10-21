import type { PlayerSummary } from '@campus-ball/shared/contract';
import { showsReliabilityMark } from '@campus-ball/shared/reliability';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const POSITIVE_LABEL = 'Always there';

/**
 * A reliability mark, and the single point where the positive-only rule is *enforced*
 * on this surface. The rule itself lives in `@campus-ball/shared/reliability`, beside
 * the function that produces the tiers, because the web public match page needs the
 * same answer.
 *
 * The rule used to be declared at each call site, and that is exactly how it broke: the
 * squad screen and the public page were both made positive-only, while
 * `components/match/roster-row.tsx` went on rendering `Flaky` in amber beside a named
 * teammate — on the roster of a match they were all about to play together. Nobody
 * reviewing the squad screen saw it, because the leak was on a screen nobody was
 * looking at.
 *
 * Enforcing it here means no screen can reintroduce the label by forgetting to guard,
 * which is why `components/ui/**` has a single owner. A caller may still skip rendering
 * this to control layout; it may not render a negative one.
 */
export function ReliabilityBadge({ badge, compact = false }: { badge: PlayerSummary['badge']; compact?: boolean }) {
  const theme = useTheme();

  if (!showsReliabilityMark(badge)) {
    return null;
  }

  return (
    <View
      accessibilityLabel={`Reliability: ${POSITIVE_LABEL}`}
      style={[styles.badge, compact && styles.compact, { borderColor: theme.primary }]}>
      <ThemedText type="caption" style={[{ color: theme.primary }, compact && styles.compactLabel]}>
        {POSITIVE_LABEL}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  compact: { maxWidth: '100%' },
  compactLabel: { fontSize: 10, lineHeight: 14, letterSpacing: 0.5 },
  // **Tightened 2026-08-26, owner-reported.** This is a mark that sits beside a name, not a
  // control, and it was padded like one — wide enough on a match roster to help squeeze the name
  // column into breaking mid-word. The border and the colour carry the meaning; the padding was
  // only ever making it bigger than what it says.
  badge: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.one,
    paddingVertical: Spacing.half,
  },
});
