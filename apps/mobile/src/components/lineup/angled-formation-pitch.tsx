import type { MatchPlayer, TeamColour } from '@campus-ball/shared/contract';
import { lineupMarkerCoordinates, type LineupMarker } from '@campus-ball/shared/lineup';
import { StyleSheet, View } from 'react-native';

import { LineupMarkerContent, markerLabel } from '@/components/lineup/marker-content';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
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
}: {
  players: MatchPlayer[];
  squadName: string;
  /** The squad's shirt colour, so this pitch dresses players exactly as the flat one does. */
  colour: TeamColour;
  /** So the viewer's own marker carries the same star it carries on the flat pitch. */
  viewerId?: string | null;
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
    <View accessibilityLabel={`${squadName} lineup, opponent hidden`}>
      <View style={styles.frame}>
        {/* The surface, and only the surface, is angled. */}
        <View style={styles.turfWrapper}>
          <View style={styles.turf}>
            <View style={styles.outerLine} />
            <View style={styles.halfway} />
            <View style={styles.centreCircle} />
            <View style={styles.farBox} />
            <View style={styles.nearBox} />
          </View>
        </View>

        {assigned.map((player, index) => {
          const flat = lineupMarkerCoordinates(markers[index] as LineupMarker, markers);
          // The shared geometry keeps a team inside its own half; here there is no other half.
          const point = angledPoint({
            ...flat,
            yPercent: ownHalfAcrossPitch(flat.yPercent),
          });
          return (
            <View
              key={player.id}
              accessibilityLabel={markerLabel(player, player.userId !== null && player.userId === viewerId)}
              style={[
                styles.marker,
                {
                  left: `${point.xPercent}%`,
                  top: `${point.yPercent}%`,
                  transform: [{ translateX: -36 }, { translateY: -25 }, { scale: point.scale }],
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
              />
            </View>
          );
        })}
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
          : `${squadName} · the other squad has not shared theirs`}
      </ThemedText>
    </View>
  );
}

const PITCH = '#14361f';
const LINE = 'rgba(255, 255, 255, 0.35)';

const styles = StyleSheet.create({
  frame: {
    width: '100%',
    aspectRatio: 1.25,
    position: 'relative',
    overflow: 'hidden',
    borderRadius: Radius.md,
    backgroundColor: PITCH,
  },
  turfWrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  turf: {
    width: '74%',
    height: '150%',
    backgroundColor: PITCH,
    transform: [{ perspective: 900 }, { rotateX: '52deg' }],
  },
  outerLine: {
    position: 'absolute',
    left: 12,
    right: 12,
    top: 12,
    bottom: 12,
    borderWidth: 2,
    borderColor: LINE,
  },
  halfway: {
    position: 'absolute',
    left: 12,
    right: 12,
    top: '50%',
    height: 2,
    backgroundColor: LINE,
  },
  centreCircle: {
    position: 'absolute',
    left: '35%',
    right: '35%',
    top: '38%',
    height: '24%',
    borderWidth: 2,
    borderColor: LINE,
    borderRadius: 999,
  },
  farBox: {
    position: 'absolute',
    left: '28%',
    right: '28%',
    top: 12,
    height: '16%',
    borderWidth: 2,
    borderColor: LINE,
  },
  nearBox: {
    position: 'absolute',
    left: '28%',
    right: '28%',
    bottom: 12,
    height: '16%',
    borderWidth: 2,
    borderColor: LINE,
  },
  marker: { position: 'absolute', width: 72, height: 50 },
  caption: { paddingTop: Spacing.two },
});
