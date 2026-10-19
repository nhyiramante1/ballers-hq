/** #268 mockup route only. No production selectors, network actions or share rendering change. */
import { CREST_COLOUR_HEX } from '@campus-ball/shared';
import type { MatchDetail } from '@campus-ball/shared/contract';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { CheckInCallout } from '@/components/match/check-in-callout';
import { checkInPrompt } from '@/view-models/check-in-prompt';
import { SquadNextMatch } from '@/components/squad/squad-next-match';
import { SquadCrestMark } from '@/components/squad/squad-crest';
import { ActionButton } from '@/components/ui/action-button';
import { CornerActionButton } from '@/components/ui/corner-action-button';
import { MatchRowCompact } from '@/components/ui/match-row-compact';
import { Screen } from '@/components/ui/screen';
import { YourRunCard } from '@/components/home/your-run-card';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { yourRun } from '@/view-models/home-result-banner';
import { useWideWebLayout } from '@/hooks/use-wide-web-layout';
import { homeDesignFixtures, type HomeDesignFixtures, type HomeDesignScene } from './home-redesign-fixtures';

export function HomeRedesignPreview({ option, scene }: { option: 'a' | 'b'; scene: HomeDesignScene }) {
  const theme = useTheme();
  const wide = useWideWebLayout();
  const [data, setData] = useState<HomeDesignFixtures | null>(null);
  const [visible, setVisible] = useState(4);
  const [notice, setNotice] = useState('');
  useEffect(() => { let live = true; setVisible(4); void homeDesignFixtures(scene).then(value => { if (live) setData(value); }); return () => { live = false; }; }, [scene]);
  const previewAction = () => setNotice('Design preview · no match or account was changed.');
  if (!data) return <Screen><ThemedText>Preparing design preview…</ThemedText></Screen>;

  const task = (label: string, subtitle: string, action: string) => (
    <Pressable accessibilityRole="button" accessibilityLabel={action} onPress={previewAction}
      style={[styles.task, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <View style={styles.taskCopy}><ThemedText type="smallBold">{label}</ThemedText><ThemedText type="small" themeColor="textSecondary">{subtitle}</ThemedText></View>
      <ThemedText type="smallBold" themeColor="primary">{action} ›</ThemedText>
    </Pressable>
  );
  const checkIn = checkInPrompt(data.current, new Date());
  const toDo = <View testID="home-design-actions" style={styles.group}>
    {checkIn && <CheckInCallout prompt={checkIn} onCheckIn={previewAction} />}
    {task('Rate your teammates', data.latest.squad.name + ' · played earlier today', 'Rate players')}
    {task('Your rating is in', data.revealed.squad.name + ' · previous match', 'See ratings')}
  </View>;
  const runData = yourRun(data.viewer, [data.latest, ...data.history.filter(match => match.id !== data.notPlayedId)]);
  const run = runData ? <YourRunCard run={runData} /> : null;
  const result = <View testID="home-design-result-group" style={styles.group}>
    <ThemedText type="label" themeColor="textSecondary">LATEST PLAYED</ThemedText>
    <ResultArtwork match={data.latest} />
    <View style={styles.actionRow}>
      <Pressable accessibilityRole="button" accessibilityLabel="Open latest played match" onPress={previewAction}><ThemedText type="smallBold" themeColor="primary">View match ›</ThemedText></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Share latest result" onPress={previewAction}><ThemedText type="smallBold" themeColor="primary">Share result ↗</ThemedText></Pressable>
    </View>
    <ThemedText type="small" themeColor="textSecondary">Ratings are open · {data.latest.venue.name}</ThemedText>
  </View>;
  const current = <View testID="home-design-current" style={styles.group}>
    <ThemedText type="label" themeColor="textSecondary">{scene === 'squad' ? 'PLAYING NOW' : 'NEXT MATCH'}</ThemedText>
    <SquadNextMatch match={data.current} viewerId={data.viewer.id} onPress={previewAction} wideHome={wide} showTimeline={false} />
  </View>;
  return <Screen wideLayout scrollResetKey={`${option}:${scene}`} wideContext={<View style={styles.rail}>
    <ThemedText type="caption" themeColor="primary">FOR YOU</ThemedText>{toDo}{run}
    <View style={[styles.note, { backgroundColor: theme.backgroundElement }]}><ThemedText type="smallBold">One result. Every past match.</ThemedText><ThemedText type="small" themeColor="textSecondary">The latest played match owns the artwork. Older games stay in Recent.</ThemedText></View>
  </View>}>
    <ThemedText type="caption" themeColor="primary">DESIGN {option.toUpperCase()} · {option === 'a' ? 'RESULT FIRST' : 'CURRENT MATCH FIRST'}</ThemedText>
    <View style={styles.heading}><View style={styles.taskCopy}><ThemedText type="section">Your Home</ThemedText><ThemedText type="small" themeColor="textSecondary">{data.viewer.displayName} · Demo matches</ThemedText></View><CornerActionButton glyph="+" label="NEW MATCH" accessibleLabel="Call a new match" onPress={previewAction} /></View>
    {!wide && toDo}
    {option === 'a' ? <>{result}{current}</> : <>{current}{result}</>}
    <View testID="home-design-recent" style={styles.group}>
      <View style={styles.heading}><ThemedText type="section">Recent</ThemedText><ThemedText type="small" themeColor="textSecondary">{data.history.length} matches</ThemedText></View>
      <ThemedText type="small" themeColor="textSecondary">Older games · newest first</ThemedText>
      {data.history.slice(0, visible).map(match => match.id === data.notPlayedId ? (
        <View key={match.id} testID="home-design-not-played" style={[styles.note, { borderColor: theme.border, borderWidth: 1 }]}>
          <ThemedText type="smallBold">{match.squad.name} · Not played</ThemedText><ThemedText type="small" themeColor="textSecondary">Nobody played. No result or podium.</ThemedText>
        </View>
      ) : <View key={match.id} testID={`home-design-recent-${match.id}`}><MatchRowCompact match={match} onPress={previewAction} /></View>)}
      {visible < data.history.length ? <ActionButton label={`Show more · ${data.history.length - visible} remaining`} onPress={() => setVisible(value => Math.min(value + 4, data.history.length))} /> : <ThemedText testID="home-design-history-end" type="small" themeColor="textSecondary">You have reached your oldest match.</ThemedText>}
    </View>
    {!wide && run}
    {notice ? <ThemedText accessibilityRole="alert" type="small" themeColor="textSecondary">{notice}</ThemedText> : null}
  </Screen>;
}

function ResultArtwork({ match }: { match: MatchDetail }) {
  const theme = useTheme();
  const away = match.awaySquad;
  const homeColour = match.squad.crest ? CREST_COLOUR_HEX[match.squad.crest.primary] : '#24553d';
  const awayColour = away?.crest ? CREST_COLOUR_HEX[away.crest.primary] : '#384953';
  const ink = '#ffffff';
  return <View testID="home-design-bleed" accessibilityLabel={away ? 'Latest played squad-versus-squad result' : 'Latest played single-squad result'} style={[styles.art, { backgroundColor: theme.backgroundElement }]}>
    <View style={styles.artBands}>
      <View style={[styles.band, { backgroundColor: homeColour === '#000000' ? '#343a3d' : homeColour }]} />
      {away ? <View style={[styles.band, { backgroundColor: awayColour === '#000000' ? '#343a3d' : awayColour }]} /> : null}
    </View>
    <View style={styles.artTop}><ThemedText type="caption" style={{ color: ink }}>FULL TIME</ThemedText><ThemedText type="caption" style={{ color: ink }}>{away ? 'SQUAD v SQUAD' : 'SQUAD GAME'}</ThemedText></View>
    <View style={styles.artIdentity}>
      <View style={styles.squadIdentity}><SquadCrestMark name={match.squad.name} crest={match.squad.crest} size={64} /><ThemedText type="smallBold" style={[styles.squadName, { color: ink }]}>{match.squad.name}</ThemedText></View>
      {away ? <><View style={styles.score}><ThemedText type="title" style={{ color: ink }}>{match.result?.homeScore != null && match.result?.awayScore != null ? `${match.result.homeScore} : ${match.result.awayScore}` : '—'}</ThemedText><ThemedText type="caption" style={{ color: ink }}>{match.result?.status === 'pending' ? 'PENDING' : 'FULL TIME'}</ThemedText></View><View style={styles.squadIdentity}><SquadCrestMark name={away.name} crest={away.crest} size={64} /><ThemedText type="smallBold" style={[styles.squadName, { color: ink }]}>{away.name}</ThemedText></View></> : <View style={styles.singleCopy}><ThemedText type="title" style={{ color: ink }}>Squad game</ThemedText><ThemedText type="small" style={{ color: ink }}>Full time. Your game counts.</ThemedText></View>}
    </View>
    <View style={styles.artFoot}><ThemedText type="caption" style={{ color: ink }}>BALLERS HQ</ThemedText><ThemedText type="small" style={{ color: ink }}>Played today</ThemedText></View>
  </View>;
}

const styles = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  group: { gap: Spacing.two }, rail: { gap: Spacing.three },
  task: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between', padding: 12, borderRadius: Radius.md, borderWidth: 1 },
  taskCopy: { flex: 1, minWidth: 120, gap: 3 }, note: { padding: 16, gap: 6, borderRadius: Radius.md },
  actionRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, minHeight: 32, alignItems: 'center' },
  art: { minHeight: 250, overflow: 'hidden', borderRadius: Radius.lg, padding: 18, justifyContent: 'space-between', gap: 20 },
  artBands: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, flexDirection: 'row' }, band: { flex: 1 },
  artTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  artIdentity: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'space-between' },
  squadIdentity: { flex: 1, alignItems: 'center', gap: 10, minWidth: 0 }, squadName: { textAlign: 'center' },
  score: { alignItems: 'center', gap: 4 }, singleCopy: { flex: 1.5, gap: 10, paddingLeft: 12 },
  artFoot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
