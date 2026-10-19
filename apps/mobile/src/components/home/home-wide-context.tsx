import type { MatchDetail, MatchSummary } from '@campus-ball/shared/contract';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { HomeCheckInCall } from '@/components/match/home-check-in-call';
import { ThemedText } from '@/components/themed-text';
import { kickoffLabel } from '@/components/ui/match-card';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { homeWideSquad } from '@/view-models/web-wide-layout';

export function HomeWideContext({
  match,
  following,
  viewerId,
  showCheckIn = true,
}: {
  // #279 fix 1: a detail, genuinely. The squad card counts the viewer's side and bench from
  // `players` through `homeWideSquad`, which a summary does not carry; given one it would print
  // "0 confirmed · 0 on the bench" with no error. Home already holds this match's detail for the
  // pitch, so it costs no extra request. `following` reads venue and kickoff only: a summary.
  match: MatchDetail;
  following: MatchSummary | null;
  viewerId: string | null;
  showCheckIn?: boolean;
}) {
  const theme = useTheme();
  const squad = homeWideSquad(match, viewerId);
  const cardStyle = [styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }];

  return (
    <View style={styles.column} accessibilityLabel="Home context">
      {showCheckIn && <HomeCheckInCall match={match} />}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${squad.name} squad`}
        onPress={() => router.push({ pathname: '/squad', params: { squadId: squad.id } } as never)}
        style={({ pressed }) => [cardStyle, pressed && styles.pressed]}>
        <ThemedText type="caption" themeColor="primary">YOUR SQUAD</ThemedText>
        <ThemedText type="section">{squad.name}</ThemedText>
        <ThemedText themeColor="textSecondary">
          {`${squad.confirmed} confirmed · ${squad.bench} on the bench`}
        </ThemedText>
        <ThemedText type="smallBold" themeColor="primary">Open squad ›</ThemedText>
      </Pressable>
      {following && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open next match after this at ${following.venue.name}`}
          onPress={() => router.push(`/match/${following.id}` as never)}
          style={({ pressed }) => [cardStyle, pressed && styles.pressed]}>
          <ThemedText type="caption" themeColor="primary">NEXT AFTER THIS</ThemedText>
          <ThemedText type="section">{following.venue.name}</ThemedText>
          <ThemedText themeColor="textSecondary">
            {kickoffLabel(following.kickoffAt, following.squad.timezone)}
          </ThemedText>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  column: { gap: Spacing.three },
  card: { gap: Spacing.two, borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.three },
  pressed: { opacity: 0.82 },
});
