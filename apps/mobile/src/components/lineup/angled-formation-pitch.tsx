import type { MatchPlayer, TeamColour } from '@campus-ball/shared/contract';
import { lineupMarkerCoordinates, type LineupMarker } from '@campus-ball/shared/lineup';
import { StyleSheet, View } from 'react-native';

import { FLAT_PITCH_COLOUR, FlatPitchSurface } from '@/components/lineup/flat-pitch-surface';
import {
  DENSITY_FACTOR,
  formationDensity,
  LineupMarkerContent,
  markerBox,
  markerLabel,
} from '@/components/lineup/marker-content';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { AngledPitchSurface } from '@/components/lineup/angled-pitch-surface';
import { angledPoint, ownHalfAcrossPitch } from '@/view-models/angled-pitch';

/**
 * **One squad's lineup on a pitch seen from behind the goal — CV-185.**
 *
 * This is the view when the opposition keeps its lineup private: there is no second half to draw,
 * so yours takes the whole pitch and the pitch is angled rather than shown from above. The owner's
 * reference is a team-management screen.
 *
 * **The turf is transformed; the players are not.** Tilting one container would tilt the names with
 * it and they would lean over. So the surface gets the rotation and the markers get projected
 * coordinates from `angledPoint`, which is why they stand on the pitch instead of lying on it.
 *
 * **Read-only, deliberately.** Dragging on a receding surface means un-projecting a touch back onto
 * the pitch, and that is only worth building once the owner has agreed this is the view.
 */
export function AngledFormationPitch({
  players,
  squadName,
  colour,
  viewerId = null,
  opponentName = null,
  flat = false,
  showArrival = false,
}: {
  players: MatchPlayer[];
  squadName: string;
  /** The squad's shirt colour, so this pitch dresses players exactly as the flat one does. */
  colour: TeamColour;
  /** So the viewer's own marker carries the same star it carries on the flat pitch. */
  viewerId?: string | null;
  /** A typed off-app opponent has no hidden squad sheet to wait for. */
  opponentName?: string | null;
  /** #273. Live matches only: fade and flag players who have not turned up. */
  showArrival?: boolean;
  /**
   * **Drawn top-down instead of angled — owner, 2026-09-30:** *"an option to have the regular non
   * slanted pitch view for the only-one-team-on-the-pitch situations."* The same one side across the
   * whole pitch, at the same line depths, on the flat pitch's own turf and markings, with no
   * perspective shrink; marker size follows the lineup's size as on the flat two-sided pitch.
   */
  flat?: boolean;
}) {
  const assigned = players.filter(
    (
      player,
    ): player is MatchPlayer & {
      lineupSlot: NonNullable<MatchPlayer['lineupSlot']>;
    } => player.lineupSlot !== null,
  );
  const markers: LineupMarker[] = assigned.map((player) => ({
    id: player.id,
    /**
     * Everyone here is on the one side that is showing, so the geometry is asked to lay out a
     * single team across the whole pitch rather than two halves. A squad match carries the side on
     * `squadId`, not on `team`, and `team` can be null for exactly that reason.
     */
    team: 'a',
    position: player.lineupSlot.position,
    ordinal: player.lineupSlot.ordinal,
  }));

  return (
    <View accessibilityLabel={opponentName == null
      ? `${squadName} lineup, opponent hidden`
      : `${squadName} lineup against ${opponentName}, one side`}>
      <View style={flat ? styles.frameFlat : styles.frame}>
        {/*
          **Drawn from the markers' own projection, shared with the editor — owner 2026-09-14.** A
          CSS-tilted turf disagreed with `angledPoint`, so players stood off the painted pitch.
        */}
        <View style={flat ? styles.stageFlat : styles.stage}>
        {flat ? <FlatPitchSurface /> : <AngledPitchSurface />}
        {assigned.map((player, index) => {
          const coordinates = lineupMarkerCoordinates(markers[index] as LineupMarker, markers);
          // The shared geometry keeps a team inside its own half; here there is no other half.
          const acrossPitch = { ...coordinates, yPercent: ownHalfAcrossPitch(coordinates.yPercent) };
          const point = flat
            ? { ...acrossPitch, scale: DENSITY_FACTOR[formationDensity(assigned.length)] }
            : angledPoint(acrossPitch);
          return (
            <View
              key={player.id}
              accessibilityLabel={markerLabel(player, player.userId !== null && player.userId === viewerId)}
              style={[
                styles.marker,
                {
                  left: `${point.xPercent}%`,
                  top: `${point.yPercent}%`,
                  // Sized at its perspective scale rather than transformed, so it stays crisp (owner, 2026-09-30).
                  ...markerBox(point.scale),
                  transform: [{ translateX: -36 * point.scale }, { translateY: -25 * point.scale }],
                },
              ]}>
              {/*
                **The flat pitch's own player template, not a second one — the owner's remedy.**
                It had drawn a shirt and an upper-cased first name, losing the rating, the position
                and the name's real casing. Sharing the template means a change to how a player is
                drawn reaches both pitches at once.
              */}
              <LineupMarkerContent
                player={player}
                colour={colour}
                isViewer={player.userId !== null && player.userId === viewerId}
                scale={point.scale}
                showArrival={showArrival}
              />
            </View>
          );
        })}
        </View>
      </View>
      {/*
        Outside the pitch, not floating over it. Inside, the keeper — who stands nearest the
        viewer, at the bottom — was drawn straight through the words.
      */}
      {/*
        **Owner: say what your own side has done, not what theirs hasn't.** With nobody placed the
        pitch was empty and still read "the other squad has not shared theirs", which blames the
        opposition for a gap only this squad can close. The line now reports the fact the reader can
        act on, and only mentions the opponent once there is a lineup here to compare against.
      */}
      <ThemedText type="caption" themeColor="textSecondary" style={styles.caption}>
        {assigned.length === 0
          ? `${squadName} · nobody picked yet`
          : opponentName == null
            ? `${squadName} · the other squad has not shared theirs`
            : `${squadName} · no ${opponentName} lineup on the app`}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: '100%',
    aspectRatio: 1.15,
    position: 'relative',
    overflow: 'hidden',
    borderRadius: Radius.md,
    backgroundColor: 'transparent',
  },
  stage: { position: 'absolute', top: '6%', bottom: '3%', left: '1%', right: '1%' },
  // Flat: the top-down pitch's own proportions and green, markers placed across all of it.
  frameFlat: {
    width: '100%',
    aspectRatio: 68 / 105,
    position: 'relative',
    overflow: 'hidden',
    borderRadius: Radius.md,
    backgroundColor: FLAT_PITCH_COLOUR,
  },
  stageFlat: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 },
  marker: { position: 'absolute', width: 72, height: 50 },
  caption: { paddingTop: Spacing.two },
});
