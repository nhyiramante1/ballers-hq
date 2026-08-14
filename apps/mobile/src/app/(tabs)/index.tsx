import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ShareMatchButton } from '@/components/match/share-match-button';
import { ActionButton } from '@/components/ui/action-button';
import { ExampleMatch } from '@/components/ui/example-match';
import { MatchCard } from '@/components/ui/match-card';
import { MatchRowCompact } from '@/components/ui/match-row-compact';
import { CornerActionButton } from '@/components/ui/corner-action-button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useMatches } from '@/hooks/use-matches';
import { canShareMatch } from '@/lib/share-match';
import { orderMatches, statusLabel } from '@/view-models/match';

export default function HomeScreen() {
  const { matches, loading, error, refresh } = useMatches();
  const ordered = orderMatches(matches);
  const next = ordered[0];
  const rest = ordered.slice(1);

  return (
    <Screen>
      <ThemedText type="caption" themeColor="primary">CALVIN BALLERS</ThemedText>
      <View style={styles.titleRow}>
        <ThemedText type="title">Next ball</ThemedText>
        {/*
          Calling a new ball belongs here, not in the hero's button stack. Those buttons
          act on the next match; this changes which match the screen is about. In the
          corner it is permanently outside that group, and it stays in one place whatever
          state the screen is in — which the previous bottom-of-screen placement did not,
          since it moved as the content above it grew.
        */}
        {next && (
          <CornerActionButton
            glyph="+"
            label="NEW BALL"
            accessibleLabel="Call for a new ball"
            onPress={() => router.push('/create' as never)}
          />
        )}
      </View>
      {loading && <ThemedText themeColor="textSecondary">Loading matches…</ThemedText>}
      {error && <ActionButton label="Try again" tone="warning" onPress={refresh} />}
      {!loading && !error && !next && (
        <View style={styles.empty}>
          <ThemedText type="section">No ball called yet</ThemedText>
          <ThemedText themeColor="textSecondary">Set a venue, time, and threshold to get the squad moving.</ThemedText>
          <ActionButton label="Call for ball" onPress={() => router.push('/create' as never)} />
          {/*
            Below the action, never above it. Someone who already knows what this app does
            wants the button, and an example pushed ahead of it would make them scroll past
            an explanation they did not ask for every time the squad is between matches.
            It earns its place on the first run and gets out of the way after.
          */}
          <ExampleMatch />
        </View>
      )}
      {next && (
        <View style={styles.hero}>
          {/*
            No status line here. `MatchCard` renders a `StatusPill` from the same value,
            so this printed "AT RISK" immediately above a card already saying "AT RISK" —
            twice, in two weights, for one fact. The pill is the right home: it sits with
            the match it describes rather than floating above the card as a second voice.
          */}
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { gap: Spacing.three },
  empty: { gap: Spacing.three },
  upcoming: { gap: Spacing.two },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
});
