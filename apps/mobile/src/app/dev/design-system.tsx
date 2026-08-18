import type { MatchDetail } from '@campus-ball/shared/contract';
import { createMockApi } from '@campus-ball/shared/mock';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { CountStrip } from '@/components/ui/count-strip';
import { MatchCard } from '@/components/ui/match-card';
import { ReliabilityBadge } from '@/components/ui/reliability-badge';
import { Screen } from '@/components/ui/screen';
import { StatusPill } from '@/components/ui/status-pill';
import { Spacing } from '@/constants/theme';

const previewSlugs = ['friday-fill', 'match-on', 'need-two'] as const;

export default function DesignSystemPreview() {
  const [matches, setMatches] = useState<MatchDetail[]>([]);

  useEffect(() => {
    let active = true;
    const api = createMockApi();
    Promise.all(
      previewSlugs.map(async (slug) => {
        const summary = (await api.listMatches()).find((match) => match.slug === slug);
        if (!summary) return null;
        return api.getMatch(summary.id);
      }),
    ).then((loaded) => {
      if (active) setMatches(loaded.filter((match): match is MatchDetail => match !== null));
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <Screen>
      <ThemedText type="caption" themeColor="primary">
        Dev / Design system
      </ThemedText>
      <ThemedText type="title">Calvin Ballers</ThemedText>
      <ThemedText themeColor="textSecondary">
        Pitch-dark surfaces, scoreboard counts, and honest commitment states.
      </ThemedText>

      <ThemedText type="section">Status</ThemedText>
      <View style={styles.row}>
        <StatusPill status="filling" />
        <StatusPill status="locked" />
        <StatusPill status="at_risk" />
        <StatusPill status="live" />
        <StatusPill status="completed" />
        <StatusPill status="cancelled" />
      </View>

      <ThemedText type="section">Reliability</ThemedText>
      <View style={styles.row}>
        <ReliabilityBadge badge="new" />
        <ReliabilityBadge badge="always" />
        <ReliabilityBadge badge="usually" />
        <ReliabilityBadge badge="flaky" />
      </View>

      <ThemedText type="section">Counts</ThemedText>
      <CountStrip counts={{ confirmed: 10, expectedTurnout: 8.4, guestsPending: 2, checkedIn: 0 }} />

      <ThemedText type="section">Actions</ThemedText>
      <View style={styles.actions}>
        {/*
          **Labelled by what each tone means, not by a sample sentence — CV-80.** The catalogue is
          where somebody learns the palette, so a row showing five colours with five unrelated
          labels teaches nothing. `danger` and `dangerSoft` are the only place both sit together
          and the whole reason to have this row: side by side, "same hue, different weight" is a
          claim you can check rather than take on trust.
        */}
        <ActionButton label="primary · the thing this screen is for" />
        <ActionButton label="secondary · the way out" tone="secondary" />
        <ActionButton label="warning · serious, still undoable" tone="warning" />
        <ActionButton label="dangerSoft · cannot be undone, blow is shared" tone="dangerSoft" />
        <ActionButton label="danger · cannot be undone, blow is one identity" tone="danger" />
      </View>

      <ThemedText type="section">Match states</ThemedText>
      {matches.length === 0 ? (
        <ThemedText themeColor="textSecondary">Loading fixture cards…</ThemedText>
      ) : (
        matches.map((match) => <MatchCard key={match.id} match={match} />)
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  actions: { gap: Spacing.two },
});
