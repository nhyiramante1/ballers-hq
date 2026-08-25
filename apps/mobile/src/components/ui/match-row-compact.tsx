import type { MatchDetail } from '@campus-ball/shared/contract';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { kickoffLabel } from '@/components/ui/match-card';
import { RsvpBadge } from '@/components/ui/rsvp-badge';
import { StatusPill } from '@/components/ui/status-pill';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * The demoted sibling of MatchCard for a dominant-hero home screen: one line of
 * identity, one line of truth, and the status pill — not the full roles/count
 * breakdown, which stays reserved for whichever match is next.
 *
 * **CV-40 adds the viewer's own answer to this row.** It carried only `StatusPill`, which
 * says whether the *match* is on — not whether *you* said yes. On a list where the whole
 * question is "have I answered this", that was the missing half, and an unanswered row was
 * indistinguishable from one already committed to.
 */
export function MatchRowCompact({ match, onPress }: { match: MatchDetail; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${match.squad.name} match at ${match.venue.name}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        pressed && styles.pressed,
      ]}>
      <View style={styles.copy}>
        <ThemedText numberOfLines={1}>{match.venue.name}</ThemedText>
        {/*
          **The squad, which the contract has been carrying for this the whole time.**
          `squadRefSchema`'s own docblock states the requirement — *"every card identifies its
          squad, so a combined feed is never ambiguous"* — and Home is exactly that combined feed.
          Owner-reported 2026-08-25: two matches on the same pitch were indistinguishable, because
          the pitch name was the only thing identifying either of them.

          Second line rather than first: the venue is what a reader scans for, and the squad is
          what disambiguates once two rows share one. Ahead of the kickoff for the same reason —
          it separates the rows that the time alone does not.
        */}
        <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1}>
          {match.squad.name} · {kickoffLabel(match.kickoffAt, match.squad.timezone)} · {match.counts.confirmed} confirmed
        </ThemedText>
      </View>
      <View style={styles.marks}>
        <StatusPill status={match.status} />
        <RsvpBadge match={match} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.compact,
  },
  copy: { flex: 1, gap: 2 },
  // Stacked rather than side by side: two pills in a row on a narrow phone push the
  // venue name into an ellipsis, and the name is what the reader scans for.
  marks: { alignItems: 'flex-end', gap: Spacing.half },
  pressed: { opacity: 0.78 },
});
