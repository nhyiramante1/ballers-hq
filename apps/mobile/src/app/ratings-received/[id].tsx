import type { MatchDetail } from '@campus-ball/shared/contract';
import { MIN_RATERS_TO_APPLY } from '@campus-ball/shared';
import { CenteredLoadingScreen } from '@/components/ui/loading-ball';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { BackButton } from '@/components/ui/back-button';
import { Screen } from '@/components/ui/screen';
import { Section } from '@/components/ui/section';
import { Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { loadFailureMessage } from '@/view-models/load-failure';
import { playedOnLabel } from '@/view-models/match';
import { raterCountCopy, revealedRaterNames } from '@/view-models/received-rating';
import { formatRating100, revealedDayScore, latenessSummary, latenessDetails } from '@campus-ball/shared/rating';

/**
 * CV-161. The per-match list of people who participated in this viewer's revealed rating.
 * Scores never appear per row: the contract severs that pairing before the client receives it.
 */
export default function RatingsReceivedScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const matchId = typeof params.id === 'string' ? params.id : '';
  const api = useMatchApi();
  const [match, setMatch] = useState<MatchDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError(null);
    void api.getMatch(matchId).then((loaded) => {
      if (current) setMatch(loaded);
    }).catch((cause) => {
      if (current) setError(cause);
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [api, matchId]);

  const names = revealedRaterNames(match?.ratingReceived ?? null);

  if (loading) {
    return <CenteredLoadingScreen label="Loading ratings…" pinnedHeader={<BackButton />} />;
  }

  if (!match || names === null) {
    return (
      <Screen pinnedHeader={<BackButton />}>
        <ThemedText type="caption" themeColor="warning">RATINGS</ThemedText>
        <ThemedText type="title">Names unavailable</ThemedText>
        <ThemedText themeColor="textSecondary">
          {match
            ? 'Who rated you appears after this match’s rating is revealed.'
            : loadFailureMessage(error, 'This match could not be found.')}
        </ThemedText>
      </Screen>
    );
  }

  return (
    <Screen pinnedHeader={<BackButton />}>
      <View style={styles.heading}>
        <ThemedText type="caption" themeColor="primary">YOUR RATINGS</ThemedText>
        <ThemedText type="title">Who rated you</ThemedText>
        <ThemedText themeColor="textSecondary">
          {match.venue.name} · {playedOnLabel(match.kickoffAt, match.squad.timezone)}
        </ThemedText>
        <ThemedText themeColor="textSecondary">{raterCountCopy(names)}</ThemedText>
        {match.ratingReceived?.status === 'revealed' && names.length >= MIN_RATERS_TO_APPLY && <>
          <ThemedText type="scoreboard" themeColor="primary">{formatRating100((revealedDayScore(match.ratingReceived) ?? 0) / 10, 'ten')}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">On the day</ThemedText>
          {latenessSummary(match.ratingReceived.adjustment) && <ThemedText type="small">{latenessSummary(match.ratingReceived.adjustment)}</ThemedText>}
          {latenessDetails(match.ratingReceived.adjustment) && <ThemedText type="caption">{latenessDetails(match.ratingReceived.adjustment)}</ThemedText>}
        </>}
      </View>
      <Section title="Teammates">
        {names.map((name, index) => (
          <View key={`${name}-${index}`} style={styles.row}>
            <ThemedText type="label">{name}</ThemedText>
          </View>
        ))}
        <ThemedText type="small" themeColor="textSecondary">
          Scores stay anonymous. This list does not show who gave which rating.
        </ThemedText>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { gap: Spacing.one },
  row: { minHeight: 44, justifyContent: 'center', paddingVertical: Spacing.one },
});
