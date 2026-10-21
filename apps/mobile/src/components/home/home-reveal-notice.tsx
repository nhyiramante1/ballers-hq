import type { MatchDetail, MyProfile } from '@campus-ball/shared/contract';
import { formatRating100, latenessSummary } from '@campus-ball/shared/rating';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Section } from '@/components/ui/section';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Spacing } from '@/constants/theme';
import { homeRevealMvp } from '@/view-models/home-reveal';
import { insufficientRevealCopy, personalRevealData } from '@/view-models/match-reveal';
import { matchTitle } from '@/view-models/match-title';
import { markRevealSeen } from '@/lib/reveal-seen-store';

export function HomeRevealNotice({ match, viewer }: { match: MatchDetail; viewer: MyProfile | null }) {
  const data = personalRevealData(match, viewer?.id ?? null, viewer);
  const played = match.ratingReceived != null || match.viewer.attendance === 'present' || match.viewer.attendance === 'late';
  const mvp = homeRevealMvp(match);
  const count = match.ratingReceived?.status === 'revealed' ? match.ratingReceived.raterNames.length : null;
  return (
    <View testID="home-reveal-notice">
      <Section style={styles.notice}>
        <View style={styles.content}>
          <View style={styles.summary}>
            <ThemedText type="section">{played ? 'Your rating is in' : 'Results are out'}</ThemedText>
            <ThemedText type="smallBold">{match.title?.trim() || matchTitle(match)}</ThemedText>
            {!data && (played && match.ratingReceived?.status === 'not_enough'
              ? <ThemedText themeColor="textSecondary">{insufficientRevealCopy(match)}</ThemedText>
              : <ThemedText themeColor="textSecondary">{played ? 'Your match ratings are ready.' : 'See the podium and match ratings.'}</ThemedText>)}
            {mvp ? <ThemedText type="smallBold">Match MVP · {mvp}</ThemedText> : null}
          </View>
          {data && <View style={styles.figure}>
            <ThemedText type="scoreboard" themeColor="primary" style={styles.rating}>{formatRating100(data.day, 'ten')}</ThemedText>
            <View style={styles.figureCopy}>
              <ThemedText>On the day</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">From {count} teammates</ThemedText>
            </View>
          </View>}
        </View>
        {data && latenessSummary(data.adjustment) && <ThemedText type="caption" themeColor="textSecondary">{latenessSummary(data.adjustment)}</ThemedText>}
        <ActionButton label={played ? 'See ratings' : 'See the podium'} accessibilityLabel={`See ratings and podium for ${match.title?.trim() || matchTitle(match)}`} onPress={() => {
          markRevealSeen(viewer?.id ?? null, match.id);
          router.push(`/match/${match.id}${played ? '?from=ratings' : ''}` as never);
        }} />
      </Section>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { paddingVertical: Spacing.compact, gap: Spacing.one },
  content: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two },
  summary: { flexGrow: 1, flexShrink: 1, flexBasis: 144, minWidth: 120, gap: Spacing.one },
  figure: { alignItems: 'center', minWidth: 120, maxWidth: '100%', flexShrink: 0 },
  // Leave room for native font ascenders, descenders and side bearings at weight 900.
  rating: { lineHeight: 80, letterSpacing: 0, paddingVertical: Spacing.half, paddingHorizontal: Spacing.one, flexShrink: 0, includeFontPadding: true },
  figureCopy: { alignItems: 'center', maxWidth: '100%' },
});
