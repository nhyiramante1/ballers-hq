import { StyleSheet, View } from 'react-native';
import type { Rsvp } from '@campus-ball/shared';
import { matchRowBadge, type RsvpTone } from '@campus-ball/shared/match-rules';

/** What the badge needs to decide: the status, and the viewer's own state. */
type MatchBadgeSubject = {
  status: Parameters<typeof matchRowBadge>[0]['status'];
  viewer: {
    rsvp: Rsvp | null;
    attendance: Parameters<typeof matchRowBadge>[0]['viewer']['attendance'];
    isOnBench?: boolean;
  };
};

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * The viewer's own answer, worn by a match card. The phone half of CV-40.
 *
 * **Same ladder as the web, from the same declaration.** `rsvpBadge` lives in
 * `packages/shared/src/match-rules` precisely so a badge cannot mean one thing here and
 * another there — the wording alone previously existed three times, including a private
 * `rsvpLabel` inside `MatchCard` that this replaces.
 *
 * Tones are resolved against the theme rather than hardcoded, so the ladder inverts with
 * dark mode the way the web's tokens do: `in` is the only filled badge, `conditional` is
 * the same hue outlined so it reads as one step short, `waitlist` is warning-coloured
 * because green would claim a place the person does not hold, `unanswered` is dashed to
 * read as a slot waiting to be filled, and `out` is muted because a clean no is not
 * argued with.
 */
/**
 * Takes the match rather than the answer, since CV-76: a finished match must not report an RSVP
 * in the present tense, and that decision needs the status, which an `Rsvp` alone cannot carry.
 * Renders nothing when `matchRowBadge` declines to claim anything.
 */
export function RsvpBadge({ match }: { match: MatchBadgeSubject }) {
  const theme = useTheme();
  const badge = matchRowBadge(match);
  if (!badge) return null;

  const tones: Record<RsvpTone, { background: string; border: string; text: string; dashed: boolean }> = {
    in: { background: theme.primary, border: theme.primary, text: theme.onPrimary, dashed: false },
    conditional: { background: 'transparent', border: theme.primary, text: theme.primary, dashed: false },
    waitlist: { background: 'transparent', border: theme.warning, text: theme.warning, dashed: false },
    unanswered: { background: 'transparent', border: theme.primary, text: theme.primary, dashed: true },
    out: { background: 'transparent', border: theme.border, text: theme.textSecondary, dashed: false },
  };
  const tone = tones[badge.tone];

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: tone.background,
          borderColor: tone.border,
          borderStyle: tone.dashed ? 'dashed' : 'solid',
        },
      ]}
    >
      <ThemedText type="caption" style={{ color: tone.text }}>
        {match.viewer.rsvp === 'in' && match.viewer.isOnBench ? "You're in · on the bench" : badge.label}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
  },
});
