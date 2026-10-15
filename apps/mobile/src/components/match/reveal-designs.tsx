import { useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { JerseyCard } from '@/components/player/jersey-card';
import { PlayerJersey } from '@/components/lineup/jersey';
import { StatTile } from '@/components/player/stat-tile';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Section } from '@/components/ui/section';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ThemePreferenceProvider } from '@/providers/theme-preference-provider';
import type { ThemeStore } from '@/lib/theme-store';
import { shareRevealImage } from '@/lib/share-reveal-image';
import { SharePodiumButton } from './share-podium-button';
import type { PersonalRevealData, RevealCardHeader } from '@/view-models/match-reveal';

export type RevealDesign = 'a' | 'b' | 'c';
export type RevealDesignPreview = {
  design: RevealDesign;
  controls: ReactNode;
  matchId: string;
  slug?: string;
  podiumCardVersion?: string | null;
  onRaters: () => void;
  onOpenCard: (kind: 'podium' | 'personal') => void;
};

export const revealPlayers = [
  { rank: 2, name: 'Theo Brandt', nickname: 'THEO', number: 8, day: '8.1', current: 70 },
  { rank: 1, name: 'Marcus Hale', nickname: 'MARCUS', number: 10, day: '8.6', current: 73 },
  { rank: 3, name: 'Riley Chen', nickname: 'RILEY', number: 11, day: '7.8', current: 68 },
] as const;

const lightStore: ThemeStore = { read: async () => 'light', write: async () => undefined, persists: false };

function CardTheme({ design, children }: { design: RevealDesign; children: ReactNode }) {
  return design === 'b'
    ? <ThemePreferenceProvider store={lightStore}>{children}</ThemePreferenceProvider>
    : children;
}

function CardHeader({ label, header }: { label: string; header?: RevealCardHeader }) {
  return (
    <View style={styles.stack}>
      <ThemedText type="caption" themeColor="primary">BALLERS HQ · {label}</ThemedText>
      <ThemedText type="section">{header?.title ?? 'EZ DUB'}</ThemedText>
      <ThemedText type="small">{header?.summary ?? 'Jama Black Stars 3–1 Caucasian Invasion'}</ThemedText>
      <ThemedText type="caption" themeColor="textSecondary">{header?.date ?? 'Thu 15 Oct · Phi Chi'}</ThemedText>
    </View>
  );
}

function PodiumBody({ design }: { design: RevealDesign }) {
  const theme = useTheme();
  return (
    <Section>
      <CardHeader label="MATCH PODIUM" />
      <ThemedText type="smallBold" themeColor="primary">MVP vote</ThemedText>
      <View style={styles.podium}>
        {revealPlayers.map(player => {
          const winner = player.rank === 1;
          const foreground = winner && design !== 'b' ? theme.onPrimary : theme.text;
          const secondary = winner && design === 'a' ? theme.onPrimary : theme.textSecondary;
          return (
            <View key={player.rank} style={styles.column}>
              {design !== 'b' && <PlayerJersey colour="black" number={player.number} nickname={player.nickname} scale={2.4} />}
              <View style={[
                styles.player,
                { backgroundColor: winner && design !== 'b' ? theme.primary : theme.backgroundSelected, borderColor: winner ? theme.primary : theme.border },
                design === 'a' && { minHeight: winner ? 212 : player.rank === 2 ? 190 : 168 },
                design === 'b' && styles.playerCard,
                design === 'b' && { minHeight: winner ? 320 : player.rank === 2 ? 290 : 270 },
                design === 'c' && { minHeight: winner ? 100 : player.rank === 2 ? 76 : 56 },
              ]}>
                {design === 'b' && <PlayerJersey colour="black" number={player.number} nickname={player.nickname} scale={2.1} />}
                <ThemedText type="section" style={{ color: foreground }}>{player.rank}</ThemedText>
                {design !== 'c' && <>
                  <ThemedText type="smallBold" style={[styles.center, { color: foreground }]}>{player.name}</ThemedText>
                  <ThemedText style={[styles.day, { color: foreground }]}>{player.day}</ThemedText>
                  <ThemedText type="caption" style={[styles.center, { color: secondary }]}>On the day / 10</ThemedText>
                  <ThemedText type="smallBold" style={[styles.center, { color: foreground }]}>Current {Math.round(player.current)}</ThemedText>
                </>}
              </View>
            </View>
          );
        })}
      </View>
      {design === 'c' && <View style={styles.statsRow}>
        {revealPlayers.map(player => <View key={player.rank} style={styles.column}>
          <ThemedText type="smallBold" style={styles.center}>{player.name}</ThemedText>
          <ThemedText style={styles.day}>{player.day}</ThemedText>
          <ThemedText type="caption" themeColor="textSecondary">Day / 10</ThemedText>
          <ThemedText type="smallBold" style={styles.center}>Current {Math.round(player.current)}</ThemedText>
        </View>)}
      </View>}
      <ThemedText type="caption" themeColor="textSecondary">On the day / 10 · Current overall rating</ThemedText>
    </Section>
  );
}

export function RevealPodiumCard({ design }: { design: RevealDesign }) {
  return <CardTheme design={design}><PodiumBody design={design} /></CardTheme>;
}

function PersonalBody({ design, data }: { design: RevealDesign; data?: PersonalRevealData }) {
  const theme = useTheme();
  const [jerseyWidth, setJerseyWidth] = useState(152);
  return (
    <Section>
      <CardHeader label="YOUR RATING" header={data?.header} />
      <View style={[styles.hero, design === 'b' && { backgroundColor: theme.backgroundSelected, borderRadius: Radius.md, padding: Spacing.three }]}>
        <View style={styles.heroRating}>
          <View style={styles.ratingText}>
            <ThemedText type="scoreboard" themeColor={design === 'c' ? 'text' : 'primary'}>{(data?.day ?? 7.4).toFixed(1)}</ThemedText>
            <ThemedText type="small">/ 10 on the day</ThemedText>
          </View>
        </View>
        <View testID="personal-rating-jersey" style={styles.jerseySpace} onLayout={event => setJerseyWidth(event.nativeEvent.layout.width)}>
          <JerseyCard player={data ? { displayName: data.displayName, nickname: data.nickname, jerseyNo: data.jerseyNo } : { displayName: 'Alex Parker', nickname: 'AP', jerseyNo: 9 }} isOwn={false} width={Math.min(360, jerseyWidth * 1.06)} compact />
        </View>
      </View>
      <ThemedText type="section">{data?.displayName ?? 'Alex Parker'}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">{data ? `${data.squadName}${data.jerseyNo === null ? '' : ` · #${data.jerseyNo}`}` : 'Jama Black Stars · #9'}</ThemedText>
      <View style={design === 'c' ? [styles.currentBand, { borderColor: theme.primary }] : undefined}>
        <StatTile label="Current overall rating" value={data ? data.current === null ? '—' : String(Math.round(data.current)) : '69'} />
      </View>
    </Section>
  );
}

export function RevealPersonalCard({ design, data }: { design: RevealDesign; data?: PersonalRevealData }) {
  return <CardTheme design={design}><PersonalBody design={design} data={data} /></CardTheme>;
}

export function RevealDesignBlock({ preview }: { preview: RevealDesignPreview }) {
  const podium = useRef<View>(null);
  const [sharing, setSharing] = useState(false);
  const [message, setMessage] = useState('');
  async function share() {
    setSharing(true);
    setMessage('');
    try {
      const { captureRevealCard } = await import('@/lib/capture-reveal-card.web');
      const blob = await captureRevealCard(podium.current);
      const outcome = await shareRevealImage(blob, 'podium');
      setMessage(outcome === 'shared' ? 'Image shared.' : 'PNG downloaded. You can send the image in any chat.');
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) setMessage(error instanceof Error ? error.message : 'Could not share the card. Try again.');
    } finally {
      setSharing(false);
    }
  }
  return (
    <View style={styles.block} testID="actual-reveal-block">
      <ThemedText type="section">Match Podium</ThemedText>
      <View ref={podium} collapsable={false}><RevealPodiumCard design={preview.design} /></View>
      {Platform.OS === 'web'
        ? <ActionButton label={sharing ? 'Preparing image…' : 'Share podium'} disabled={sharing} onPress={() => void share()} />
        : <SharePodiumButton slug={preview.slug ?? 'review-squad-completed'} version={preview.podiumCardVersion} />}
      <ActionButton label="Open podium card" tone="secondary" onPress={() => preview.onOpenCard('podium')} />
      <ThemedText type="section">Your rating</ThemedText>
      <RevealPersonalCard design={preview.design} />
      <ActionButton label="Open my rating card" tone="secondary" onPress={() => preview.onOpenCard('personal')} />
      {message ? <ThemedText type="small" accessibilityRole="alert">{message}</ThemedText> : null}
      <ActionButton label="See who rated you" tone="secondary" onPress={preview.onRaters} />
    </View>
  );
}

export function RevealHomeNotice({ onPress }: { onPress: () => void }) {
  return (
    <Section title="Your rating is in">
      <ThemedText type="scoreboard" themeColor="primary">7.4</ThemedText>
      <ThemedText>/ 10 on the day · From 4 teammates</ThemedText>
      <ThemedText>Current 69</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">EZ DUB · Jama Black Stars 3–1 Caucasian Invasion</ThemedText>
      <ActionButton label="View reveal" onPress={onPress} />
    </Section>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.two },
  stack: { gap: Spacing.one },
  podium: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.one, marginTop: Spacing.three },
  column: { flex: 1, minWidth: 0, alignItems: 'center', gap: Spacing.two },
  player: { width: '100%', borderWidth: 1, borderTopLeftRadius: Radius.md, borderTopRightRadius: Radius.md, padding: Spacing.one, alignItems: 'center', gap: Spacing.one },
  playerCard: { borderRadius: Radius.md, paddingVertical: Spacing.two, minHeight: 290 },
  statsRow: { flexDirection: 'row', gap: Spacing.one, paddingVertical: Spacing.two },
  center: { textAlign: 'center' },
  day: { fontSize: 28, lineHeight: 34, fontWeight: '800' },
  hero: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.three },
  heroRating: { flex: 1, minWidth: 0, alignItems: 'center' },
  ratingText: { gap: Spacing.one, alignItems: 'flex-start', transform: [{ translateX: -Spacing.two }] },
  jerseySpace: { flex: 1.2, minWidth: 0, alignItems: 'flex-end', justifyContent: 'center', transform: [{ translateX: -Spacing.three }] },
  currentBand: { borderLeftWidth: 4, paddingLeft: Spacing.two },
});
