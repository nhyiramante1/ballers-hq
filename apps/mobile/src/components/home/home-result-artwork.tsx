import { CREST_COLOUR_HEX } from '@campus-ball/shared';
import type { MatchSummary } from '@campus-ball/shared/contract';
import { StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { SquadCrestMark } from '@/components/squad/squad-crest';
import { kickoffLabel } from '@/components/ui/match-card';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { resultPending, resultReportedScore } from '@/view-models/home-result-banner';

// #279 fix 1: reads squads, title, kickoff and `result` only — all on the summary.
export function HomeResultArtwork({ match }: { match: MatchSummary }) {
  const theme = useTheme();
  const away = match.awaySquad ?? (match.opponentName ? { name: match.opponentName, crest: null } : null);
  const singleTitle = match.title?.trim() || match.squad.name;
  const homeColour = match.squad.crest ? CREST_COLOUR_HEX[match.squad.crest.primary] : '#24553d';
  const awayColour = away?.crest ? CREST_COLOUR_HEX[away.crest.primary] : '#384953';
  const ink = '#ffffff';
  const score = resultReportedScore(match);
  const pending = resultPending(match);
  return <View testID="home-result-artwork" accessibilityLabel={away ? 'Latest played squad-versus-squad result' : 'Latest played single-squad result'} style={[styles.art, { backgroundColor: theme.backgroundElement }]}>
    <View style={styles.artBands}>
      <View style={[styles.band, { backgroundColor: match.squad.crest?.primary === 'white' ? '#7c8784' : homeColour === '#000000' ? '#4a5058' : homeColour }]} />
      {away ? <View style={[styles.band, { backgroundColor: away.crest?.primary === 'white' ? '#7c8784' : awayColour === '#000000' ? '#4a5058' : awayColour }]} /> : null}
    </View>
    <View style={styles.artTop}><ThemedText type="caption" style={{ color: ink }}>FULL TIME</ThemedText>{away && <ThemedText type="caption" style={{ color: ink, flexShrink: 1, textAlign: 'right' }}>{match.title?.trim() || 'SQUAD v SQUAD'}</ThemedText>}</View>
    <View style={styles.artIdentity}>
      <View style={styles.squadIdentity}><SquadCrestMark name={match.squad.name} crest={match.squad.crest} size={64} />{(away || singleTitle !== match.squad.name) && <ThemedText type="smallBold" style={[styles.squadName, { color: ink }]}>{match.squad.name}</ThemedText>}</View>
      {away ? <>{score && <View style={styles.score}><ThemedText type={score.length > 7 ? "smallBold" : "title"} style={{ color: ink }}>{score}</ThemedText>{pending && <ThemedText type="caption" style={{ color: ink }}>PENDING</ThemedText>}</View>}<View style={styles.squadIdentity}><SquadCrestMark name={away.name} crest={away.crest} size={64} /><ThemedText type="smallBold" style={[styles.squadName, { color: ink }]}>{away.name}</ThemedText></View></> : <View style={styles.singleCopy}><ThemedText type="title" style={{ color: ink }}>{singleTitle}</ThemedText>{score && <ThemedText type="title" style={{ color: ink }}>{score}</ThemedText>}{score && pending && <ThemedText type="caption" style={{ color: ink }}>PENDING</ThemedText>}</View>}
    </View>
    <View style={styles.artFoot}><ThemedText type="caption" style={{ color: ink }}>BALLERS HQ</ThemedText><ThemedText type="small" style={{ color: ink }}>{kickoffLabel(match.kickoffAt, match.squad.timezone)}</ThemedText></View>
  </View>;
}


const styles = StyleSheet.create({
  art: { minHeight: 250, overflow: 'hidden', borderRadius: Radius.lg, padding: 18, justifyContent: 'space-between', gap: 20 },
  artBands: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, flexDirection: 'row' }, band: { flex: 1 },
  artTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  artIdentity: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'space-between' },
  squadIdentity: { flex: 1, alignItems: 'center', gap: 10, minWidth: 0 }, squadName: { textAlign: 'center' },
  score: { alignItems: 'center', gap: 4, flexShrink: 1, minWidth: 0 }, singleCopy: { flex: 1.5, minWidth: 0, gap: 10, paddingLeft: 12 },
  artFoot: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between', alignItems: 'center' },
});
