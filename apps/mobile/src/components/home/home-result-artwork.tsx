import { CREST_COLOUR_HEX } from '@campus-ball/shared';
import type { MatchDetail, MatchSummary, TeamColour } from '@campus-ball/shared/contract';
import { Image, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { SquadCrestMark } from '@/components/squad/squad-crest';
import { JERSEY_ART } from '@/components/lineup/jersey-art';
import { kickoffLabel } from '@/components/ui/match-card';
import { Radius } from '@/constants/theme';
import { resultPending, resultReportedScore } from '@/view-models/home-result-banner';
import { ResultArtGradient } from './result-art-gradient';

const KIT_BAND: Record<TeamColour,string> = { black:'#4a5058',white:'#7c8784',green:'#1d7635',blue:'#1a56db',red:'#b42318',yellow:'#a87f00' };
const colourName = (colour: TeamColour) => colour[0]!.toUpperCase() + colour.slice(1);
const ink = '#ffffff';

export function HomeResultArtwork({ match }: { match: MatchSummary & Partial<Pick<MatchDetail, 'lineup'>> }) {
  const away = match.awaySquad ?? (match.opponentName ? { name: match.opponentName, crest: null } : null);
  const title = match.title?.trim() || (away ? `${match.squad.name} v ${away.name}` : 'Full time');
  const score = resultReportedScore(match);
  const pending = resultPending(match);
  const colours = match.lineup?.teamColours;
  const kits = !away && score !== null && colours !== undefined;
  const band = (crest: typeof match.squad.crest, fallback: string) => crest?.primary === 'white' ? '#7c8784' : crest?.primary === 'black' ? '#4a5058' : crest ? CREST_COLOUR_HEX[crest.primary] : fallback;
  const side = (name: string, crest: typeof match.squad.crest, kit?: TeamColour) => <View style={styles.side}>
    {kit ? <View style={[styles.shirtPlate,kit==='black' && {backgroundColor:'rgba(255,255,255,.26)'}]}><Image accessibilityLabel={`${name} kit shirt`} source={JERSEY_ART[kit] as never} resizeMode="contain" style={styles.shirt} /></View>
      : <SquadCrestMark name={name} crest={crest} size={58} />}
    <ThemedText type="smallBold" numberOfLines={2} style={styles.sideName}>{name}</ThemedText>
  </View>;
  return <View testID="home-result-artwork" accessibilityLabel={away ? 'Latest played squad-versus-squad result' : 'Latest played single-squad result'} style={styles.art}>
    <View style={styles.bands}>
      <View style={[styles.band,{backgroundColor:kits ? KIT_BAND[colours.a] : band(match.squad.crest,'#24553d')}]} />
      {(kits || away) && <View style={[styles.band,{backgroundColor:kits ? KIT_BAND[colours.b] : band(away!.crest,'#384953')}]} />}
    </View>
    <ResultArtGradient />
    <View testID="home-result-squad" style={styles.header}>
      <SquadCrestMark name={match.squad.name} crest={match.squad.crest} size={30} />
      <ThemedText type="smallBold" numberOfLines={1} style={styles.squadName}>{match.squad.name}</ThemedText>
      <ThemedText type="caption" style={styles.status}>FULL TIME</ThemedText>
    </View>
    <ThemedText testID="home-result-title" type="title" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.4}
      style={[styles.title,{fontSize:Math.min(26,Math.floor(310 / Math.max(1,title.length*.58)))}]}>{title}</ThemedText>
    {kits || away ? <View style={styles.matchup}>
      {kits ? side(colourName(colours.a),null,colours.a) : side(match.squad.name,match.squad.crest)}
      <View testID="home-result-score" style={styles.score}>
        {score ? <ThemedText type="title" adjustsFontSizeToFit numberOfLines={1} style={styles.digits}>{score}</ThemedText> : <ThemedText style={styles.sideName}>FULL TIME</ThemedText>}
        {score && pending && <ThemedText type="caption" style={styles.pending}>PENDING</ThemedText>}
      </View>
      {kits ? side(colourName(colours.b),null,colours.b) : side(away!.name,away!.crest)}
    </View> : <View style={styles.single}><SquadCrestMark name={match.squad.name} crest={match.squad.crest} size={72} />
      {/* A summary carries no lineup, so a scored single-squad card can land here and still owes its score. */}
      {score && <ThemedText testID="home-result-score" type="title" style={styles.digits}>{score}</ThemedText>}
      {score && pending && <ThemedText type="caption" style={styles.pending}>PENDING</ThemedText>}</View>}
    <View style={styles.footer}><ThemedText type="small" style={styles.facts}>{match.venue.name} · {kickoffLabel(match.kickoffAt,match.squad.timezone)}</ThemedText></View>
  </View>;
}

const styles=StyleSheet.create({
  art:{minHeight:290,overflow:'hidden',borderRadius:Radius.lg,padding:20,gap:18,backgroundColor:'#17271e'},
  bands:{position:'absolute',inset:0,flexDirection:'row'},band:{flex:1},
  header:{flexDirection:'row',alignItems:'center',gap:9},squadName:{color:ink,flex:1,minWidth:0},status:{color:'#e5eee8',fontSize:9,letterSpacing:1},
  title:{color:ink,width:'100%',textAlign:'center',lineHeight:34},
  matchup:{flexDirection:'row',alignItems:'center',width:'100%',minHeight:112},side:{flex:1,minWidth:0,alignItems:'center',gap:10},
  sideName:{color:ink,textAlign:'center',fontSize:12,lineHeight:18},
  shirtPlate:{padding:5,borderRadius:14,backgroundColor:'rgba(5,15,10,.24)',borderWidth:1,borderColor:'rgba(255,255,255,.18)'},shirt:{width:64,height:58},
  score:{width:104,alignItems:'center',justifyContent:'center',gap:4},digits:{color:ink,fontSize:48,lineHeight:58,letterSpacing:-2,textAlign:'center'},
  pending:{color:'#ffe09a',fontSize:9,letterSpacing:1.4},single:{alignItems:'center',paddingVertical:4,gap:6},
  footer:{borderTopWidth:1,borderTopColor:'rgba(255,255,255,.22)',paddingTop:12},facts:{color:'#e5eee8',textAlign:'center',fontSize:11,lineHeight:18},
});
