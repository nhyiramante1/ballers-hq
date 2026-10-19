import type { MatchDetail } from '@campus-ball/shared/contract';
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
  match: MatchDetail;
  following: MatchDetail | null;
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
