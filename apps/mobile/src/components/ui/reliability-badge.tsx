import type { PlayerSummary } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const POSITIVE_LABEL = 'Always there';

/**
 * Whether a reliability tier earns a visible mark.
 *
 * Only the top tier does. The owner settled this on 2026-08-13: reliability is
 * positive-only, nobody is labelled negatively, and the honest number — the show rate —
 * carries the rest. A label is a threshold that sticks; a percentage moves every match
 * played, so it rewards turning up rather than recording that you did not.
 */
export function showsReliabilityBadge(badge: PlayerSummary['badge']): boolean {
  return badge === 'always';
}

/**
 * A reliability mark, and the single point where the positive-only rule is enforced.
 *
 * The rule used to live at each call site, and that is exactly how it was broken: the
 * squad screen and the public page were both made positive-only, while
 * `components/match/roster-row.tsx` went on rendering `Flaky` in amber beside a named
 * teammate — on the roster of a match they were all about to play together. Nobody
 * reviewing the squad screen saw it, because the leak was on a screen nobody was looking
 * at.
 *
 * Enforcing it here means no screen can reintroduce the label by forgetting to guard,
 * which is the reason `components/ui/**` has a single owner in the first place. A caller
 * may still skip rendering this to control layout; it may not render a negative one.
 */
export function ReliabilityBadge({ badge }: { badge: PlayerSummary['badge'] }) {
  const theme = useTheme();

  if (!showsReliabilityBadge(badge)) {
    return null;
  }

  return (
    <View
      accessibilityLabel={`Reliability: ${POSITIVE_LABEL}`}
      style={[styles.badge, { borderColor: theme.primary }]}>
      <ThemedText type="caption" style={{ color: theme.primary }}>
        {POSITIVE_LABEL}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
});
