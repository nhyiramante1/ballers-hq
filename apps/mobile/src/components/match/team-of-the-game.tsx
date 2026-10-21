import type { MatchDetail } from '@campus-ball/shared/contract';
import { formatRating100 } from '@campus-ball/shared/rating';
import { StyleSheet, View } from 'react-native';
import { FlatPitchSurface, FLAT_PITCH_COLOUR } from '@/components/lineup/flat-pitch-surface';
import { LineupMarkerContent } from '@/components/lineup/marker-content';
import { Section } from '@/components/ui/section';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { teamOfTheGame } from '@/view-models/team-of-the-game';

export function TeamOfTheGame({ match, viewerId }: { match: MatchDetail; viewerId: string | null }) {
  const team = teamOfTheGame(match);
  if (!team) return null;
  return <Section title="Team of the Game">
    <ThemedText type="small" themeColor="textSecondary">{team.players.length} of {team.ratedCount} rated players</ThemedText>
    <View testID="team-of-the-game" style={styles.pitch}>
      <FlatPitchSurface />
      {team.rows.map((row, index) => <View key={`${row.position}-${index}`} style={styles.row}>
        {row.players.map(({ player, position, score }) => <View key={player.id} testID={`game-team-${player.id}`}
          accessible accessibilityLabel={`${player.displayName}, ${position.toUpperCase()}${score === null ? '' : `, day score ${formatRating100(score, 'ten')}`}`}
          style={styles.marker}>
          <LineupMarkerContent player={player} position={position} density="roomy"
            colour={match.lineup.teamColours[player.team ?? 'a']}
            isViewer={player.userId !== null && player.userId === viewerId}
            ratingText={score === null ? null : formatRating100(score, 'ten')} />
        </View>)}
      </View>)}
    </View>
  </Section>;
}

const styles = StyleSheet.create({
  pitch: { width: '100%', maxWidth: 640, alignSelf: 'center', minHeight: 280, paddingHorizontal: Spacing.one,
    paddingVertical: Spacing.three, justifyContent: 'space-around', gap: Spacing.three,
    overflow: 'hidden', borderRadius: Radius.md, backgroundColor: FLAT_PITCH_COLOUR },
  row: { flexDirection: 'row', justifyContent: 'space-evenly', alignItems: 'center', minHeight: 64 },
  marker: { alignItems: 'center' },
});
