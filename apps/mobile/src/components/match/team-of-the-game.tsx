import type { MatchDetail } from '@campus-ball/shared/contract';
import { formatRating100 } from '@campus-ball/shared/rating';
import { StyleSheet, View } from 'react-native';
import { FlatPitchSurface, FLAT_PITCH_COLOUR } from '@/components/lineup/flat-pitch-surface';
import { AngledPitchSurface } from '@/components/lineup/angled-pitch-surface';
import { PitchStyleToggle } from '@/components/lineup/one-side-pitch';
import { usePitchStyle } from '@/hooks/use-pitch-style';
import { angledPoint } from '@/view-models/angled-pitch';
import { gameTeamPoints } from '@campus-ball/shared/team-of-the-game';
import { markerBox } from '@/components/lineup/marker-content';
import { ShareTeamOfTheGameButton } from './share-team-of-the-game-button';
import { LineupMarkerContent } from '@/components/lineup/marker-content';
import { Section } from '@/components/ui/section';
import { ThemedText } from '@/components/themed-text';
import { Radius } from '@/constants/theme';
import { teamOfTheGame } from '@/view-models/team-of-the-game';

export function TeamOfTheGame({ match, viewerId }: { match: MatchDetail; viewerId: string | null }) {
  const [pitchStyle, setPitchStyle] = usePitchStyle();
  const team = teamOfTheGame(match);
  if (!team) return null;
  const angled = pitchStyle === 'angled';
  const half = !angled && team.players.length <= 5;
  return <Section title="Team of the Game">
    <ThemedText type="small" themeColor="textSecondary">{team.players.length} of {team.ratedCount} rated players</ThemedText>
    <ThemedText type="small" themeColor="textSecondary">On-the-day scores · ↑ Above overall · ↓ Below overall</ThemedText>
    <PitchStyleToggle value={pitchStyle} onChange={setPitchStyle} />
    <View testID="team-of-the-game" accessibilityLabel={`${half ? 'Half' : 'Full'} ${pitchStyle} pitch`} style={[styles.pitch,
      { aspectRatio: angled ? 0.95 : half ? 1.15 : 0.7, backgroundColor: angled ? 'transparent' : FLAT_PITCH_COLOUR }]}>
      <View style={angled ? styles.angledStage : styles.stage}>
      {angled ? <AngledPitchSurface /> : <View style={half ? styles.halfSurface : styles.stage}><FlatPitchSurface /></View>}
      {gameTeamPoints(team).map(({ player, position, score, formDirection, xPercent, yPercent }) => {
        const point = angled ? angledPoint({ xPercent, yPercent }) : { xPercent, yPercent, scale: 1.12 };
        const box = markerBox(point.scale);
        return <View key={player.id} testID={`game-team-${player.id}`}
          accessible accessibilityLabel={`${player.displayName}, ${position.toUpperCase()}${score === null ? '' : `, day score ${formatRating100(score, 'ten')}${formDirection ? `, ${formDirection === 'up' ? 'above' : 'below'} overall rating` : ''}`}`}
          style={[styles.marker, { left: `${point.xPercent}%`, top: `${point.yPercent}%`, ...box, marginLeft: -box.width / 2, marginTop: -box.height / 2 }]}>
          <LineupMarkerContent player={player} position={position} scale={point.scale}
            colour={match.lineup.teamColours[player.team ?? 'a']}
            isViewer={player.userId !== null && player.userId === viewerId}
            ratingFormDirection={score === null ? null : formDirection}
            ratingText={score === null ? null : formatRating100(score, 'ten')} />
        </View>;
      })}
      </View>
    </View>
    <ShareTeamOfTheGameButton slug={match.slug} />
  </Section>;
}

const styles = StyleSheet.create({
  pitch: { width: '100%', maxWidth: 640, alignSelf: 'center',
    overflow: 'hidden', borderRadius: Radius.md, backgroundColor: FLAT_PITCH_COLOUR },
  stage: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  angledStage: { position: 'absolute', left: '1%', right: '1%', top: '6%', bottom: '4%' },
  halfSurface: { position: 'absolute', left: 0, right: 0, top: '-100%', height: '200%' },
  marker: { position: 'absolute', alignItems: 'center' },
});
