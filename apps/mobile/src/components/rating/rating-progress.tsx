import { StyleSheet, View } from 'react-native';
import { MIN_RATERS_TO_APPLY } from '@campus-ball/shared';
import type { MatchDetail } from '@campus-ball/shared/contract';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const WORDS = ['Zero', 'One', 'Two', 'Three'];

export function ratingProgressCopy(count: number) {
  return {
    count: `${count} ${count === 1 ? 'teammate has' : 'teammates have'} rated you so far`,
    // Owner, 2026-10-15: "One more needed for your rating to lock".
    needed: count < MIN_RATERS_TO_APPLY
      ? `${WORDS[MIN_RATERS_TO_APPLY - count] ?? MIN_RATERS_TO_APPLY - count} more needed for your rating to lock` : null,
  };
}

export function RatingProgress({ count }: { count: number | null | undefined }) {
  if (count == null) return null;
  const copy = ratingProgressCopy(count);
  return <View>
    <ThemedText type="small">{copy.count}</ThemedText>
    {copy.needed && <ThemedText type="small" themeColor="textSecondary">{copy.needed}</ThemedText>}
  </View>;
}

export function RatedByProgress({ viewer }: { viewer: MatchDetail['viewer'] }) {
  const theme = useTheme();
  if (!viewer.canRate || (!viewer.hasRatedTeammates && viewer.ratingsGiven.length === 0) ||
      viewer.ratingsReceivedCount == null) return null;
  const copy = ratingProgressCopy(viewer.ratingsReceivedCount);
  // Prominent on purpose (owner, 2026-10-15): checking your count sits below the card, but it is
  // the reason to come back while ratings land, so it is a card, not a footnote.
  return (
    <View style={[styles.card, { borderColor: theme.primary, backgroundColor: theme.backgroundSelected }]}>
      <ThemedText type="label">You have rated.</ThemedText>
      <ThemedText>{copy.count}.</ThemedText>
      <ThemedText themeColor="textSecondary">{copy.needed ? `${copy.needed}.` : 'Your rating locks at the reveal.'}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.one, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.three },
});
