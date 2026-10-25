import type { MatchDetail, MyProfile } from '@campus-ball/shared/contract';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { PersonalRatingCard } from './personal-rating-card';
import { SharePodiumButton } from './share-podium-button';
import { Section } from '@/components/ui/section';
import { ActionButton } from '@/components/ui/action-button';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useThemePreference } from '@/providers/theme-preference-provider';
import { useMatchApi } from '@/hooks/use-match-api';
import { podiumCardUrl } from '@/lib/share-podium';
import { insufficientRevealCopy, matchPodiumVersion, matchRevealAvailable, personalRevealData } from '@/view-models/match-reveal';
import { markRevealSeen } from '@/lib/reveal-seen-store';
import { DayRanking } from './day-ranking';

export function MatchRevealBlock({ match, viewerId, ratingsFirst = false }: { match: MatchDetail; viewerId: string | null; ratingsFirst?: boolean }) {
  const api = useMatchApi();
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const available = matchRevealAvailable(match);
  useFocusEffect(useCallback(() => {
    if (available) markRevealSeen(viewerId, match.id);
  }, [available, viewerId, match.id]));
  useEffect(() => {
    let active = true;
    void api.me().then(value => { if (active && value.id === viewerId) setProfile(value); }).catch(() => undefined);
    return () => { active = false; };
  }, [api, viewerId]);
  const data = personalRevealData(match, viewerId, profile?.id === viewerId ? profile : null);
  if (!matchRevealAvailable(match)) return null;

  const personal = data ? <>
    <ThemedText type="section">Your rating</ThemedText>
    <PersonalRatingCard data={data} onRestore={() => router.push('/recruiting' as never)} />
    <ActionButton label="See who rated you" tone="secondary" onPress={() => router.push(`/ratings-received/${match.id}` as never)} />
  </> : match.ratingReceived?.status === 'not_enough' ? <Section title="Your rating">
    <ThemedText themeColor="textSecondary">{insufficientRevealCopy(match)}</ThemedText>
  </Section> : null;

  return (
    <View testID="match-reveal-block" style={styles.stack}>
      {ratingsFirst && personal}
      {ratingsFirst && <DayRanking rows={match.ratingsRevealedAt && Date.parse(match.ratingsRevealedAt) <= Date.now() ? match.dayRanking : null} />}
      {!ratingsFirst && <>
      <DayRanking rows={match.ratingsRevealedAt && Date.parse(match.ratingsRevealedAt) <= Date.now() ? match.dayRanking : null} />
      {personal}
      </>}
    </View>
  );
}

/** Image state only, with no additional profile/API request when moved below the lineup. */
export function MatchPodium({ match }: { match: MatchDetail }) {
  const { mode } = useThemePreference();
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const version = matchPodiumVersion(match);
  const url = version ? podiumCardUrl(match.slug, mode, version) : null;
  if (!matchRevealAvailable(match)) return null;
  return <Section title="Match Podium">
        {url && failedImage !== url ? <Image
          accessibilityLabel="Match podium: top three players with day and current ratings"
          source={{ uri: url }}
          contentFit="contain"
          cachePolicy="memory-disk"
          recyclingKey={url}
          onError={() => setFailedImage(url)}
          style={styles.poster}
        /> : <ThemedText themeColor="textSecondary">The match podium image is not available yet. You can share the match link.</ThemedText>}
        <SharePodiumButton slug={match.slug} version={failedImage === url ? null : version} />
      </Section>;
}

const styles = StyleSheet.create({
  stack: { gap: Spacing.two },
  poster: { width: '100%', aspectRatio: 1080 / 1040, borderRadius: Radius.md },
});
