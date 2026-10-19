import { START_RATING, type Position, type Team } from '@campus-ball/shared';
import type { MatchPlayer, TeamColours } from '@campus-ball/shared/contract';
import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View, type DimensionValue } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { lineupMarkerCoordinates, type LineupMarker } from '@campus-ball/shared/lineup';
import { projectedMarkerPoint } from '@/view-models/angled-pitch';
import { AngledPitchSurface } from '@/components/lineup/angled-pitch-surface';
import { GhostJersey, PlayerJersey } from '@/components/lineup/jersey';
import {
  DENSITY_FACTOR,
  formationDensity,
  LineupMarkerContent,
  markerBox,
  compactLineupName,
  compactPreferredPosition,
  markerLabel,
} from '@/components/lineup/marker-content';
import { TEAM_COLOUR_STYLE } from '@/components/lineup/team-colours';
import { useLineupDragGesture } from '@/components/lineup/use-lineup-drag-gesture';
import { FLAT_PITCH_COLOUR, FlatPitchSurface } from '@/components/lineup/flat-pitch-surface';

const DEFAULT_TEAM_COLOURS: TeamColours = { a: 'green', b: 'white' };

type AssignedPlayer = MatchPlayer & {
  team: Team;
  lineupSlot: NonNullable<MatchPlayer['lineupSlot']>;
};

export type FormationDensity = 'roomy' | 'standard' | 'dense';

export type PlayerMarkerInteraction = {
  markerRef?: (view: View | null) => void;
  selected: boolean;
  dragging: boolean;
  onPress: () => void;
  onDrop: (x: number, y: number) => void;
  onDragStart: (x: number, y: number) => void;
  onDragMove: (x: number, y: number) => void;
  onDragEnd: () => void;
};

export { formationDensity };

export function FormationPitch({
  players,
  viewerId,
  generated,
  editing = false,
  overlay,
  playerInteraction,
  teamColours = DEFAULT_TEAM_COLOURS,
  angled = false,
  oneSide = angled,
  showArrival = false,
}: {
  players: MatchPlayer[];
  viewerId: string | null;
  generated: boolean;
  /** Editor mode keeps the full pitch visible even before its first assignment. */
  editing?: boolean;
  overlay?: ReactNode;
  playerInteraction?: (player: MatchPlayer) => PlayerMarkerInteraction;
  /** #273. Live matches only: fade and flag players who have not turned up. */
  showArrival?: boolean;
  teamColours?: TeamColours;
  /**
   * Draw one squad across the whole pitch, seen from behind the goal. A mode of this pitch
   * rather than a second one — see `markerPosition`.
   */
  angled?: boolean;
  /** Spread one side over the whole pitch even when shown flat. */
  oneSide?: boolean;
}) {
  const assigned = players.filter(isAssigned);
  const ready = generated && assigned.length > 0;
  const density = formationDensity(assigned.length);

  return (
    <View
      accessibilityLabel={editing ? `Manual lineup pitch with ${assigned.length} assigned players` : ready ? `Generated lineup with ${assigned.length} players` : 'Lineup not generated'}
      style={[styles.pitch, playerInteraction && styles.pitchEditing, angled && styles.pitchAngled, !ready && !editing && styles.pitchPending]}>
      {/*
        **Angled: one stage, drawn from the markers' own projection — owner 2026-09-14.** The tilted
        photograph disagreed with `angledPoint`, so the striker stood above the far goal line and a
        band of empty green sat over the pitch. The drawn surface, the drop bands (`overlay`) and the
        markers now share one inset stage, so all three read the same percentages.
      */}
      <View pointerEvents="box-none" style={angled ? styles.angledStage : StyleSheet.absoluteFill}>
        {angled ? (
          <AngledPitchSurface />
        ) : (
          // Turf and markings, shared with the one-side pitch's flat view (2026-09-30).
          <FlatPitchSurface />
        )}
        {overlay}
        {(ready || editing) && assigned.map((player) => (
          <PlayerMarker
            key={player.id}
            player={player}
            peers={assigned}
            density={density}
            isViewer={player.userId !== null && player.userId === viewerId}
            interaction={playerInteraction?.(player)}
            teamColours={teamColours}
            angled={angled}
            oneSide={oneSide}
            showArrival={showArrival}
          />
        ))}
      </View>
      {!ready && !editing && (
        <View style={styles.pendingCopy}>
          <ThemedText type="label" style={styles.pitchText}>Lineup not ready</ThemedText>
          <ThemedText type="small" style={styles.pitchMuted}>
            The formation appears when the host generates teams.
          </ThemedText>
        </View>
      )}
    </View>
  );
}

function isAssigned(player: MatchPlayer): player is AssignedPlayer {
  return player.team !== null && player.lineupSlot !== null;
}

/**
 * Adapts an assigned player to the shared geometry — see `lineupMarkerCoordinates`.
 *
 * **The maths moved to `@campus-ball/shared/lineup` on 2026-08-26** so the web formation view
 * cannot drift from this one. What stays here is the only part that is genuinely React Native:
 * turning percentages into `DimensionValue` strings.
 */
/**
 * **One pitch, drawn flat or angled — CV-185's editor half.**
 *
 * The angled view is a *mode of this component*, not a second pitch. A second one would have to
 * grow its own markers, its own gestures and its own drop handling, and this file has already
 * watched a jersey, a drop marker and a title rule each become two implementations that agreed
 * until they didn't.
 *
 * Angled, the whole squad takes the pitch alone: `ownHalfAcrossPitch` opens its half across all of
 * it and `angledPoint` projects, returning a scale so the far end draws smaller.
 */
function markerPosition(
  player: AssignedPlayer,
  peers: AssignedPlayer[],
  angled: boolean,
  oneSide: boolean,
): { left: DimensionValue; top: DimensionValue; scale: number } {
  const toMarker = (candidate: AssignedPlayer): LineupMarker => ({
    id: candidate.id,
    team: candidate.team,
    position: candidate.lineupSlot.position,
    ordinal: candidate.lineupSlot.ordinal,
  });
  const flat = lineupMarkerCoordinates(toMarker(player), peers.map(toMarker));
  const point = projectedMarkerPoint(flat, player.team, angled, oneSide);
  return { left: `${point.xPercent}%`, top: `${point.yPercent}%`, scale: point.scale };
}

function PlayerMarker({
  player,
  peers,
  density,
  isViewer,
  interaction,
  teamColours,
  angled,
  oneSide,
  showArrival,
}: {
  player: AssignedPlayer;
  peers: AssignedPlayer[];
  density: FormationDensity;
  isViewer: boolean;
  interaction?: PlayerMarkerInteraction;
  teamColours: TeamColours;
  angled: boolean;
  oneSide: boolean;
  showArrival: boolean;
}) {
  const { scale, ...position } = markerPosition(player, peers, angled, oneSide);
  const preferredPosition = player.preferredPositions?.[0] ?? null;
  const preferredLabel = compactPreferredPosition(preferredPosition);
  const { gesture: dragGesture, onPress: press } = useLineupDragGesture({
    enabled: interaction !== undefined,
    onDrop: interaction?.onDrop,
    onDragStart: interaction?.onDragStart,
    onDragMove: interaction?.onDragMove,
    onDragEnd: interaction?.onDragEnd,
    onPress: interaction?.onPress,
  });
  return (
    <GestureDetector gesture={dragGesture}>
      <Pressable
        ref={interaction?.markerRef}
        collapsable={false}
        accessibilityRole={interaction ? 'button' : undefined}
        accessibilityLabel={markerLabel(player, isViewer)}
        accessibilityHint={interaction ? 'Drag to move or swap this player. Or tap, then tap a position. Scroll using space around the shirts.' : undefined}
        accessibilityState={interaction ? { selected: interaction.selected } : undefined}
        onPress={interaction ? press : undefined}
        style={[
          styles.markerBox,
          sizedMarkerBox(DENSITY_FACTOR[density] * scale),
          position,
          // Upright on a receding surface: the turf tilts, the player does not. Sized, not
          // transformed, so the labels are rasterised at the size they are shown (owner, 2026-09-30).
          interaction?.selected && styles.markerSelected,
          interaction?.dragging && styles.markerDragging,
          Platform.OS === 'web' && interaction && ({ touchAction: 'none' } as never),
        ]}>
        <LineupMarkerContent
          player={player}
          colour={teamColours[player.team]}
          isViewer={isViewer}
          density={density}
          scale={scale}
          showArrival={showArrival}
        />
      </Pressable>
    </GestureDetector>
  );
}

/** A marker's box at its drawn size, centred on its point. */
function sizedMarkerBox(factor: number) {
  const { width, height } = markerBox(factor);
  return { width, height, marginLeft: -width / 2, marginTop: -height / 2 };
}

/**
 * **The marker shirt — rendered artwork since 2026-08-26, five rectangles before that.**
 *
 * It was a body, two rotated sleeves and a neck stacked as `View`s, repeated up to twenty-two
 * times on the screen people look at most. The asset is a back view, matching `jersey-card.tsx`'s
 * hero render and the fact that a shirt number belongs on the back.
 *
 * **Six files rather than one tinted file, and the difference is the shading.** React Native's
 * `tintColor` replaces every non-transparent pixel, which would flatten the fabric to a
 * silhouette and throw away the only thing the artwork adds. Each variant is instead a multiply
 * blend of one white render against one `TEAM_COLOUR_STYLE.jersey` hex, produced at asset time —
 * so the colour is exact, the folds survive, and all six are the same shirt rather than six
 * separately drawn ones that would never quite match.
 *
 * The number stays live text on top: it is data, it changes per player, and vector type is what
 * keeps it legible at this size.
 */
export { GhostJersey, PlayerJersey };
export { compactLineupName, compactPreferredPosition };


const styles = StyleSheet.create({
  pitch: {
    width: '100%',
    aspectRatio: 68 / 105,
    position: 'relative',
    overflow: 'hidden',
    borderRadius: Radius.md,
    backgroundColor: FLAT_PITCH_COLOUR,
  },
  pitchPending: { aspectRatio: 1.25 },
  // Keep the nearest bench row within a phone's drag range; do not grow a desktop editor into
  // a screen-tall pitch. Read-only formations retain their original proportions.
  pitchEditing: { maxWidth: 400, alignSelf: 'center', aspectRatio: 0.86 },
  /* Near-square: the receding pitch is wider than it is deep on screen, so a 68:105 box left dead green above it. */
  pitchAngled: { aspectRatio: 1.15, backgroundColor: 'transparent' },
  /* Room above the far goal line for a striker's name and below the near one for the keeper's. */
  angledStage: { position: 'absolute', top: '6%', bottom: '3%', left: '1%', right: '1%' },
  pendingCopy: {
    position: 'absolute',
    left: Spacing.four,
    right: Spacing.four,
    top: '35%',
    alignItems: 'center',
    gap: Spacing.one,
    padding: Spacing.three,
    borderRadius: Radius.md,
    backgroundColor: 'rgba(7, 28, 16, 0.78)',
  },
  pitchText: { color: '#f7f7f1', textAlign: 'center' },
  pitchMuted: { color: 'rgba(247, 247, 241, 0.74)', textAlign: 'center' },
  markerBox: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  markerSelected: { borderWidth: 2, borderColor: '#f7dd42', borderRadius: Radius.sm },
  markerDragging: { opacity: 0.18 },
  markerContent: { position: 'relative', width: 72, height: 50 },
  positionLabel: { position: 'absolute', left: 2, top: 27, color: 'rgba(255,255,255,0.58)', fontSize: 7, lineHeight: 9, fontWeight: '800' },
  jerseyWrap: { position: 'absolute', left: 17, top: 1, width: 38, height: 34 },
  jersey: { width: 38, height: 33, position: 'relative', alignItems: 'center', justifyContent: 'center' },
  jerseyArt: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  // Sits on the back of the shirt: below the collar, above the hem. Owner moved it up a
  // point on 2026-08-26 — it was reading low against the shoulders.
  jerseyNumber: { marginTop: 1, color: '#12331e', fontSize: 11, lineHeight: 13, fontWeight: '900' },
  playerName: { position: 'absolute', left: 1, right: 1, top: 36, color: '#ffffff', fontSize: 10, lineHeight: 12, fontWeight: '800', textAlign: 'center', textShadowColor: '#07180d', textShadowRadius: 3 },
  ratingText: { position: 'absolute', right: 2, top: 27, color: 'rgba(255,255,255,0.78)', fontSize: 7, lineHeight: 9, fontWeight: '900' },
  viewerMark: { position: 'absolute', right: -5, top: 0, width: 15, height: 15, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: '#f7dd42', borderWidth: 1, borderColor: '#8c7400' },
  viewerStar: { color: '#765d00', fontSize: 9, lineHeight: 10, fontWeight: '900' },
});
