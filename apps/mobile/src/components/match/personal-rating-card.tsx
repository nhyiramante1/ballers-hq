import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { JerseyCard } from '@/components/player/jersey-card';
import { StatTile } from '@/components/player/stat-tile';
import { ThemedText } from '@/components/themed-text';
import { Section } from '@/components/ui/section';
import { Spacing } from '@/constants/theme';
import type { PersonalRevealData } from '@/view-models/match-reveal';
import { formatRating100, latenessSummary, latenessDetails } from '@campus-ball/shared/rating';

export function PersonalRatingCard({ data }: { data: PersonalRevealData }) {
  const [jerseyWidth, setJerseyWidth] = useState(152);
  return (
    <Section>
      <View style={styles.stack}>
        <ThemedText type="caption" themeColor="primary">BALLERS HQ · YOUR RATING</ThemedText>
        <ThemedText type="section">{data.header.title}</ThemedText>
        <ThemedText type="small">{data.header.summary}</ThemedText>
        <ThemedText type="caption" themeColor="textSecondary">{data.header.date}</ThemedText>
      </View>
      <View style={styles.hero}>
        <View style={styles.heroRating}>
          <View style={styles.ratingText}>
            <ThemedText type="scoreboard" themeColor="primary">{formatRating100(data.day, 'ten')}</ThemedText>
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
      <StatTile label="Current overall rating" value={formatRating100(data.current)} />
    </Section>
  );
}

const styles = StyleSheet.create({
  stack: { gap: Spacing.one },
  hero: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.three },
  heroRating: { flex: 1, minWidth: 0, alignItems: 'center' },
  ratingText: { gap: Spacing.one, alignItems: 'flex-start', transform: [{ translateX: -Spacing.two }] },
  jerseySpace: { flex: 1.2, minWidth: 0, alignItems: 'flex-end', justifyContent: 'center', transform: [{ translateX: -Spacing.three }] },
});
