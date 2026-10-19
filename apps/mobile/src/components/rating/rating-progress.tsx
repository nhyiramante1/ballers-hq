import { View } from 'react-native';
import { MIN_RATERS_TO_APPLY } from '@campus-ball/shared';
import { ThemedText } from '@/components/themed-text';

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
