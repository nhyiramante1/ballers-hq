import type { MatchSummary } from '@campus-ball/shared/contract';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { ratingProgressCopy } from '@/components/rating/rating-progress';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { matchTitle } from '@/view-models/match-title';

/** One open-window entry point, shared by latest-played Home and the match screen. */
export function MatchRatingCard({ match }: { match: MatchSummary }) {
  const theme = useTheme();
  if (!match.viewer.canRate || match.notPlayedAt || match.attendanceUnrecorded) return null;
  const rated = match.viewer.hasRatedTeammates || match.viewer.ratingsGiven.length > 0;
  const added = rated ? match.viewer.newPlayersToRate ?? 0 : 0;
  const title = match.title?.trim() || matchTitle(match);
  const progress = match.viewer.ratingsReceivedCount == null ? null : ratingProgressCopy(match.viewer.ratingsReceivedCount);
  return (
    <View testID="match-rating-card" style={[styles.card, {
      borderColor: theme.primary,
      backgroundColor: rated ? theme.backgroundSelected : theme.backgroundElement,
    }]}>
      <ThemedText type="label" themeColor="primary">{rated ? 'You have rated.' : 'Rate players'}</ThemedText>
      <ThemedText type="smallBold">{rated ? title : `Rate your teammates from ${title}`}</ThemedText>
      {progress && <View>
        <ThemedText type="small">{progress.count}.</ThemedText>
        {progress.needed && <ThemedText type="small" themeColor="textSecondary">{progress.needed}.</ThemedText>}
      </View>}
      {added > 0 && <ThemedText type="smallBold" accessibilityRole="alert">
        {`${added} new ${added === 1 ? 'player' : 'players'} to rate`}
      </ThemedText>}
      <ActionButton label={added > 0 ? 'Rate new players' : rated ? 'Change ratings' : 'Rate players'}
        onPress={() => router.push(`/rate/${match.id}` as never)} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.three, gap: Spacing.two },
});
