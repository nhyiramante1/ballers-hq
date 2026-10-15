import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import MatchDetailScreen from '@/app/match/[id]';
import { HomeScreen } from '@/app/(tabs)/index';
import RatingsReceivedScreen from '@/app/ratings-received/[id]';
import { RevealPersonalCard, RevealPodiumCard, RevealHomeNotice, type RevealDesignPreview } from '@/components/match/reveal-designs';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Screen } from '@/components/ui/screen';
import { Section } from '@/components/ui/section';
import { Spacing } from '@/constants/theme';
import { createRevealPreviewApi } from '@/lib/reveal-preview-api';
import { MatchApiContext } from '@/providers/match-api-provider';

export default function RevealPreviewScreen() {
  if (!__DEV__ && process.env.EXPO_PUBLIC_REVEAL_DESIGN_PREVIEW !== '1') return null;
  return <ActualAppPreview />;
}

function ActualAppPreview() {
  const api = useMemo(createRevealPreviewApi, []);
  const design = 'a' as const;
  const [screen, setScreen] = useState<'match' | 'home' | 'raters' | 'podium' | 'personal'>('match');
  const [matchId, setMatchId] = useState('');
  useEffect(() => {
    let active = true;
    void api.listMatches().then(matches => { if (active) setMatchId(matches[0]?.id ?? ''); });
    return () => { active = false; };
  }, [api]);
  const controls = (
    <Section title="Match Podium · Option A">
      <ThemedText type="small" themeColor="textSecondary">Real Match/Home screens, app components, jersey artwork and theme. Fictional ratings; no live changes.</ThemedText>
      <View style={styles.row}>
        <ActionButton style={styles.choice} label="Match screen" tone="secondary" onPress={() => setScreen('match')} />
        <ActionButton style={styles.choice} label="Home screen" tone="secondary" onPress={() => setScreen('home')} />
      </View>
    </Section>
  );
  const preview: RevealDesignPreview = { design, controls, matchId, onRaters: () => setScreen('raters'), onOpenCard: setScreen };
  if (!matchId) return <Screen>{controls}<ThemedText>Loading the demo match…</ThemedText></Screen>;
  return (
    <MatchApiContext.Provider value={api}>
      {screen === 'match' && <MatchDetailScreen key={matchId} revealPreview={preview} />}
      {screen === 'home' && <HomeScreen revealPreview={{ controls, notice: <RevealHomeNotice onPress={() => setScreen('match')} /> }} />}
      {screen === 'raters' && <View style={styles.fill}>{controls}<RatingsReceivedScreen previewMatchId={matchId} /></View>}
      {(screen === 'podium' || screen === 'personal') && <Screen>{controls}{screen === 'podium' ? <RevealPodiumCard design={design} /> : <RevealPersonalCard design={design} />}<ThemedText type="small" themeColor="textSecondary">Podium images can be shared from the match screen. Your personal rating card is in-app only tonight.</ThemedText><ActionButton label="Back to match" tone="secondary" onPress={() => setScreen('match')} /></Screen>}
    </MatchApiContext.Provider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row', gap: Spacing.one },
  choice: { flex: 1 },
});
