import { View } from 'react-native';
import { MIN_RATERS_TO_APPLY } from '@campus-ball/shared';
import type { MatchDetail } from '@campus-ball/shared/contract';
import { ThemedText } from '@/components/themed-text';

export function ratingProgressCopy(count: number) {
  return {
    count: `${count} ${count === 1 ? 'teammate has' : 'teammates have'} rated you so far`,
    needed: count < MIN_RATERS_TO_APPLY
      ? `${MIN_RATERS_TO_APPLY - count} more needed for your rating to count` : null,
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
  if (!viewer.canRate || (!viewer.hasRatedTeammates && viewer.ratingsGiven.length === 0) ||
      viewer.ratingsReceivedCount == null) return null;
  const copy = ratingProgressCopy(viewer.ratingsReceivedCount);
  return (
    <ThemedText type="small" themeColor="textSecondary">
      You rated · {copy.count}{copy.needed ? ` · ${copy.needed}` : ''}
    </ThemedText>
  );
}
