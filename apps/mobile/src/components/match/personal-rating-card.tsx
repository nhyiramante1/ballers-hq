import { useState } from 'react';
import { ActionButton } from '@/components/ui/action-button';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { JerseyCard } from '@/components/player/jersey-card';
import { StatTile } from '@/components/player/stat-tile';
import { ThemedText } from '@/components/themed-text';
import { Section } from '@/components/ui/section';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { dayRatingFontSize, DAY_RATING_INK_INSET, DAY_RATING_TRACKING } from '@/view-models/day-rating-text';
import type { PersonalRevealData } from '@/view-models/match-reveal';
import { formatRating100, latenessSummary, latenessDetails } from '@campus-ball/shared/rating';

export function PersonalRatingCard({ data, onRestore }: { data: PersonalRevealData; onRestore?: () => void }) {
  const [jerseyWidth, setJerseyWidth] = useState(152);
  const { width, fontScale } = useWindowDimensions();
  const [measuredRatingWidth, setRatingWidth] = useState<number | null>(null);
  const rating = formatRating100(data.day, 'ten');
  const ratingWidth = measuredRatingWidth ?? (Math.min(width, MaxContentWidth) - Spacing.three * 5) / 2.2;
  const fontSize = dayRatingFontSize(ratingWidth, rating.length, fontScale);
  return (
    <Section>
      <View style={styles.stack}>
        <ThemedText type="caption" themeColor="primary">BALLERS HQ · YOUR RATING</ThemedText>
        <ThemedText type="section">{data.header.title}</ThemedText>
        <ThemedText type="small">{data.header.summary}</ThemedText>
        <ThemedText type="caption" themeColor="textSecondary">{data.header.date}</ThemedText>
      </View>
      <View style={styles.hero}>
        <View style={styles.heroRating} onLayout={event => setRatingWidth(event.nativeEvent.layout.width)}>
          <View style={styles.ratingText}>
            <ThemedText testID="personal-day-rating" type="scoreboard" themeColor="primary" style={[styles.dayRating, { fontSize, lineHeight: Math.ceil(fontSize * 1.25) }]}>{rating}</ThemedText>
            <ThemedText type="small">On the day</ThemedText>
          </View>
        </View>
        <View testID="personal-rating-jersey" style={styles.jerseySpace} onLayout={event => setJerseyWidth(event.nativeEvent.layout.width)}>
          <JerseyCard player={data} isOwn={false} width={Math.min(360, jerseyWidth * 1.06)} compact />
        </View>
      </View>
      <ThemedText type="section">{data.displayName}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">{data.squadName}{data.jerseyNo === null ? '' : ` · #${data.jerseyNo}`}</ThemedText>
      {latenessSummary(data.adjustment) && <ThemedText type="smallBold" themeColor="textSecondary">{latenessSummary(data.adjustment)}</ThemedText>}
      {latenessDetails(data.adjustment) && <ThemedText type="caption" themeColor="textSecondary">{latenessDetails(data.adjustment)}</ThemedText>}
      {(data.adjustment?.penalty ?? 0) > 0 && onRestore && <ActionButton label="Lateness restored by recruiting" tone="secondary" onPress={onRestore} />}
      <StatTile label="Current overall rating" value={formatRating100(data.current)} />
    </Section>
  );
}

const styles = StyleSheet.create({
  stack: { gap: Spacing.one },
  hero: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.three },
  heroRating: { flex: 1, minWidth: 0, alignItems: 'center' },
  ratingText: { gap: Spacing.one, alignItems: 'center', maxWidth: '100%' },
  // Native Text clips ink to its measured advance. Keep heavy digit side bearings inside
  // that box; the shared scoreboard's negative tracking is too tight for a day rating.
  dayRating: { letterSpacing: DAY_RATING_TRACKING, fontVariant: ['tabular-nums'], paddingVertical: Spacing.half, paddingHorizontal: DAY_RATING_INK_INSET, flexShrink: 0, overflow: 'visible', includeFontPadding: true },
  jerseySpace: { flex: 1.2, minWidth: 0, alignItems: 'flex-end', justifyContent: 'center', transform: [{ translateX: -Spacing.three }] },
});
