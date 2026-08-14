import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ShareMatchButton } from '@/components/match/share-match-button';
import { ActionButton } from '@/components/ui/action-button';
import { MatchCard } from '@/components/ui/match-card';
import { MatchRowCompact } from '@/components/ui/match-row-compact';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useMatches } from '@/hooks/use-matches';
import { canShareMatch } from '@/lib/share-match';
import { orderMatches, statusLabel } from '@/view-models/match';

export default function HomeScreen() {
  const theme = useTheme();
  const { matches, loading, error, refresh } = useMatches();
  const ordered = orderMatches(matches);
  const next = ordered[0];
  const rest = ordered.slice(1);

  return (
    <Screen>
      <ThemedText type="caption" themeColor="primary">CALVIN BALLERS</ThemedText>
      <ThemedText type="title">Next ball</ThemedText>
      {loading && <ThemedText themeColor="textSecondary">Loading matches…</ThemedText>}
      {error && <ActionButton label="Try again" tone="warning" onPress={refresh} />}
      {!loading && !error && !next && (
        <View style={styles.empty}>
          <ThemedText type="section">No ball called yet</ThemedText>
          <ThemedText themeColor="textSecondary">Set a venue, time, and threshold to get the squad moving.</ThemedText>
          <ActionButton label="Call for ball" onPress={() => router.push('/create' as never)} />
        </View>
      )}
      {next && (
        <View style={styles.hero}>
          <ThemedText type="label" themeColor={next.status === 'at_risk' ? 'warning' : 'primary'}>{statusLabel(next.status)}</ThemedText>
          <MatchCard match={next} onPress={() => router.push(`/match/${next.id}` as never)} />
          <ActionButton label="View match" onPress={() => router.push(`/match/${next.id}` as never)} />
          {canShareMatch(next.status) && <ShareMatchButton match={next} />}
        </View>
      )}
      {rest.length > 0 && (
        <View style={styles.upcoming}>
          <ThemedText type="section">Also coming up</ThemedText>
          {rest.map((match) => (
            <MatchRowCompact key={match.id} match={match} onPress={() => router.push(`/match/${match.id}` as never)} />
          ))}
        </View>
      )}
      {/*
        Calling a new ball is not one of the hero's actions and used to sit inside it, as
        the third of three equal-width buttons under a block whose entire subject is one
        match. Two of those act on that match; this one creates a different one. Stacked
        identically, they read as a set, and the odd one out is the only one that leaves
        the screen's subject.

        So it moves below everything the screen is *about*, behind a rule: here is the next
        ball and what you can do about it, here is what else is coming, or start a new one.
        Rendered only when there is a next ball — the empty state already offers this as its
        primary action, which is right there and wrong here, and showing both would put the
        same label on screen twice.
      */}
      {next && (
        <View style={[styles.newBall, { borderTopColor: theme.divider }]}>
          <ActionButton label="Call for ball" tone="secondary" onPress={() => router.push('/create' as never)} />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { gap: Spacing.three },
  empty: { gap: Spacing.three },
  upcoming: { gap: Spacing.two },
  newBall: { borderTopWidth: 1, paddingTop: Spacing.three },
});
