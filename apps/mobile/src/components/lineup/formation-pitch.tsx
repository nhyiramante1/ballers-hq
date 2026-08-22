import { START_RATING, type Position, type Team } from '@campus-ball/shared';
import type { MatchPlayer, TeamColours } from '@campus-ball/shared/contract';
import type { ReactNode } from 'react';
import { PanResponder, Platform, Pressable, StyleSheet, View, type DimensionValue } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { TEAM_COLOUR_STYLE } from '@/components/lineup/team-colours';

const PITCH = '#174a2b';
const PITCH_DARK = '#10391f';
const LINE = 'rgba(245, 247, 239, 0.64)';
const DEFAULT_TEAM_COLOURS: TeamColours = { a: 'green', b: 'white' };

type AssignedPlayer = MatchPlayer & {
  team: Team;
  lineupSlot: NonNullable<MatchPlayer['lineupSlot']>;
};

export type FormationDensity = 'roomy' | 'standard' | 'dense';

export type PlayerMarkerInteraction = {
  selected: boolean;
  dragging: boolean;
  onPress: () => void;
  onDrop: (x: number, y: number) => void;
  onDragStart: (x: number, y: number) => void;
  onDragMove: (x: number, y: number) => void;
  onDragEnd: () => void;
};

export function formationDensity(playerCount: number): FormationDensity {
  if (playerCount <= 8) return 'roomy';
  if (playerCount >= 18) return 'dense';
  return 'standard';
}

export function compactLineupName(displayName: string): string {
  const parts = displayName.trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return parts[0] ?? 'Player';
  const first = parts[0] ?? 'Player';
  const last = parts.at(-1);
  return last ? `${first} ${last.slice(0, 1).toUpperCase()}.` : first;
}

export function compactPreferredPosition(position: Position | null): string {
  return position?.toUpperCase() ?? 'NO PREF';
}

export function FormationPitch({
  players,
  viewerId,
  generated,
  editing = false,
  overlay,
  playerInteraction,
  teamColours = DEFAULT_TEAM_COLOURS,
}: {
  players: MatchPlayer[];
  viewerId: string | null;
  generated: boolean;
  /** Editor mode keeps the full pitch visible even before its first assignment. */
  editing?: boolean;
  overlay?: ReactNode;
  playerInteraction?: (player: MatchPlayer) => PlayerMarkerInteraction;
  teamColours?: TeamColours;
}) {
  const assigned = players.filter(isAssigned);
  const ready = generated && assigned.length > 0;
  const density = formationDensity(assigned.length);

  return (
    <View
      accessibilityLabel={editing ? `Manual lineup pitch with ${assigned.length} assigned players` : ready ? `Generated lineup with ${assigned.length} players` : 'Lineup not generated'}
      style={[styles.pitch, !ready && !editing && styles.pitchPending]}>
      <PitchMarkings />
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
        />
      ))}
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

function markerPosition(player: AssignedPlayer, peers: AssignedPlayer[]): { left: DimensionValue; top: DimensionValue } {
  const row = peers
    .filter((candidate) => candidate.team === player.team && candidate.lineupSlot.position === player.lineupSlot.position)
    .sort((left, right) => left.lineupSlot.ordinal - right.lineupSlot.ordinal);
  const index = Math.max(0, row.findIndex((candidate) => candidate.id === player.id));
  const x = horizontalPosition(index, row.length, player.lineupSlot.position);
  const y = verticalPosition(player.team, player.lineupSlot.position);
  return { left: `${x}%`, top: `${y}%` };
}

function horizontalPosition(index: number, rowSize: number, position: Position): number {
  // A lone player owns the centre of their positional line. Width only communicates a
  // partnership (or larger line), so applying it to one player made a false formation.
  if (rowSize === 1) return 50;
  // Each line owns a different natural width: midfield is narrowest, forwards sit farther
  // out, and defenders form the widest base. Larger rows expand in measured steps while
  // the fixed marker box remains the collision unit.
  const pairHalfWidth: Record<Position, number> = { gk: 14, def: 24, mid: 12, fwd: 19 };
  const expansion: Record<Position, number> = { gk: 8, def: 6, mid: 12, fwd: 8 };
  const halfWidth = Math.min(36, pairHalfWidth[position] + Math.max(0, rowSize - 2) * expansion[position]);
  return 50 - halfWidth + (index / (rowSize - 1)) * halfWidth * 2;
}

function verticalPosition(team: Team, position: Position): number {
  // These compact bands make each side read as a unit while retaining a full marker box
  // between neighbouring positional lines at the 390px review width.
  const upper: Record<Position, number> = { gk: 8, def: 23.5, mid: 34, fwd: 44.5 };
  return team === 'b' ? upper[position] : 100 - upper[position];
}

function PlayerMarker({
  player,
  peers,
  density,
  isViewer,
  interaction,
  teamColours,
}: {
  player: AssignedPlayer;
  peers: AssignedPlayer[];
  density: FormationDensity;
  isViewer: boolean;
  interaction?: PlayerMarkerInteraction;
  teamColours: TeamColours;
}) {
  const position = markerPosition(player, peers);
  const preferredPosition = player.preferredPositions?.[0] ?? null;
  const preferredLabel = compactPreferredPosition(preferredPosition);
  const panResponder = PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => interaction !== undefined && (Math.abs(gesture.dx) > 7 || Math.abs(gesture.dy) > 7),
    onMoveShouldSetPanResponderCapture: (_, gesture) => interaction !== undefined && (Math.abs(gesture.dx) > 7 || Math.abs(gesture.dy) > 7),
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
    onPanResponderGrant: (event, gesture) => {
      const point = markerScreenPoint(event.nativeEvent, gesture.x0, gesture.y0);
      interaction?.onDragStart(point.x, point.y);
    },
    onPanResponderMove: (event, gesture) => {
      if (Platform.OS === 'web') return;
      const point = markerScreenPoint(event.nativeEvent, gesture.moveX, gesture.moveY);
      interaction?.onDragMove(point.x, point.y);
    },
    onPanResponderRelease: (event, gesture) => {
      const point = markerScreenPoint(event.nativeEvent, gesture.moveX, gesture.moveY);
      interaction?.onDrop(point.x, point.y);
      interaction?.onDragEnd();
    },
    onPanResponderTerminate: () => interaction?.onDragEnd(),
  });
  return (
    <Pressable
      accessibilityRole={interaction ? 'button' : undefined}
      accessibilityLabel={`${compactLineupName(player.displayName)}, rating ${player.rating ?? START_RATING}, prefers ${preferredPosition ?? 'no position'}${isViewer ? ', you' : ''}`}
      accessibilityHint={interaction ? 'Drag to another tactical position, or tap and then tap a position.' : undefined}
      accessibilityState={interaction ? { selected: interaction.selected } : undefined}
      onPress={interaction?.onPress}
      style={[
        styles.markerBox,
        markerBoxStyle[density],
        position,
        interaction?.selected && styles.markerSelected,
        interaction?.dragging && styles.markerDragging,
        Platform.OS === 'web' && interaction && ({ touchAction: 'none' } as never),
      ]}
      {...panResponder.panHandlers}>
      <View style={[styles.markerContent, markerContentStyle[density]]}>
        <View style={styles.jerseyWrap}>
          <Jersey colour={teamColours[player.team]} number={player.jerseyNo} />
          {isViewer && (
            <View accessibilityLabel="You" style={styles.viewerMark}>
              <ThemedText style={styles.viewerStar}>★</ThemedText>
            </View>
          )}
        </View>
        <ThemedText style={styles.positionLabel}>{preferredLabel}</ThemedText>
        <ThemedText style={styles.ratingText}>{player.rating ?? START_RATING}</ThemedText>
        <ThemedText numberOfLines={1} style={styles.playerName}>{compactLineupName(player.displayName)}</ThemedText>
      </View>
    </Pressable>
  );
}

function markerScreenPoint(nativeEvent: unknown, fallbackX: number, fallbackY: number): { x: number; y: number } {
  if (Platform.OS === 'web') {
    const pointer = nativeEvent as { clientX?: number; clientY?: number; pageX?: number; pageY?: number };
    if (Number.isFinite(pointer.clientX) && Number.isFinite(pointer.clientY)) {
      return { x: pointer.clientX as number, y: pointer.clientY as number };
    }
    if (Number.isFinite(pointer.pageX) && Number.isFinite(pointer.pageY)) {
      return { x: pointer.pageX as number, y: pointer.pageY as number };
    }
  }
  return { x: fallbackX, y: fallbackY };
}

const markerBoxStyle = StyleSheet.create({
  roomy: { width: 82, height: 58, marginLeft: -41, marginTop: -29 },
  standard: { width: 72, height: 50, marginLeft: -36, marginTop: -25 },
  dense: { width: 58, height: 42, marginLeft: -29, marginTop: -21 },
});

const markerContentStyle = StyleSheet.create({
  roomy: { transform: [{ scale: 1.12 }] },
  standard: { transform: [{ scale: 1 }] },
  dense: { transform: [{ scale: 0.78 }] },
});

function Jersey({ colour, number }: { colour: TeamColours[Team]; number?: number | null }) {
  const colours = TEAM_COLOUR_STYLE[colour];
  return (
    <View aria-hidden style={styles.jersey}>
      <View style={[styles.leftSleeve, { backgroundColor: colours.jersey, borderColor: PITCH_DARK }]} />
      <View style={[styles.rightSleeve, { backgroundColor: colours.jersey, borderColor: PITCH_DARK }]} />
      <View style={[styles.jerseyBody, { backgroundColor: colours.jersey, borderColor: PITCH_DARK }]}>
        {number !== null && number !== undefined && <ThemedText style={[styles.jerseyNumber, { color: colours.number }]}>{number}</ThemedText>}
      </View>
      <View style={styles.neck} />
    </View>
  );
}

function PitchMarkings() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={styles.outerLine} />
      <View style={styles.halfway} />
      <View style={styles.centreCircle} />
      <View style={styles.centreSpot} />
      <View style={[styles.penaltyBox, styles.topBox]} />
      <View style={[styles.goalBox, styles.topGoalBox]} />
      <View style={[styles.penaltySpot, styles.topPenaltySpot]} />
      <View style={[styles.penaltyBox, styles.bottomBox]} />
      <View style={[styles.goalBox, styles.bottomGoalBox]} />
      <View style={[styles.penaltySpot, styles.bottomPenaltySpot]} />
    </View>
  );
}

const styles = StyleSheet.create({
  pitch: {
    width: '100%',
    aspectRatio: 68 / 105,
    position: 'relative',
    overflow: 'hidden',
    borderRadius: Radius.md,
    backgroundColor: PITCH,
  },
  pitchPending: { aspectRatio: 1.25 },
  outerLine: { position: 'absolute', inset: 8, borderWidth: 1.5, borderColor: LINE },
  halfway: { position: 'absolute', left: 8, right: 8, top: '50%', borderTopWidth: 1.5, borderColor: LINE },
  centreCircle: {
    position: 'absolute',
    width: 76,
    height: 76,
    left: '50%',
    top: '50%',
    marginLeft: -38,
    marginTop: -38,
    borderWidth: 1.5,
    borderRadius: 38,
    borderColor: LINE,
  },
  centreSpot: { position: 'absolute', width: 5, height: 5, left: '50%', top: '50%', marginLeft: -2.5, marginTop: -2.5, borderRadius: 3, backgroundColor: LINE },
  penaltyBox: { position: 'absolute', width: '62%', height: '17%', left: '19%', borderWidth: 1.5, borderColor: LINE },
  goalBox: { position: 'absolute', width: '32%', height: '7%', left: '34%', borderWidth: 1.5, borderColor: LINE },
  topBox: { top: 8, borderTopWidth: 0 },
  topGoalBox: { top: 8, borderTopWidth: 0 },
  bottomBox: { bottom: 8, borderBottomWidth: 0 },
  bottomGoalBox: { bottom: 8, borderBottomWidth: 0 },
  penaltySpot: { position: 'absolute', width: 5, height: 5, left: '50%', marginLeft: -2.5, borderRadius: 3, backgroundColor: LINE },
  topPenaltySpot: { top: '12%' },
  bottomPenaltySpot: { bottom: '12%' },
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
  jersey: { width: 38, height: 33, position: 'relative' },
  jerseyBody: { position: 'absolute', left: 9, top: 4, width: 22, height: 29, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 4 },
  leftSleeve: { position: 'absolute', left: 4, top: 6, width: 10, height: 11, borderWidth: 1, borderRadius: 3, transform: [{ rotate: '-22deg' }] },
  rightSleeve: { position: 'absolute', right: 2, top: 6, width: 10, height: 11, borderWidth: 1, borderRadius: 3, transform: [{ rotate: '22deg' }] },
  neck: { position: 'absolute', left: 16, top: 3, width: 7, height: 5, borderBottomLeftRadius: 5, borderBottomRightRadius: 5, backgroundColor: PITCH_DARK },
  jerseyNumber: { color: '#12331e', fontSize: 11, lineHeight: 13, fontWeight: '900' },
  playerName: { position: 'absolute', left: 1, right: 1, top: 36, color: '#ffffff', fontSize: 10, lineHeight: 12, fontWeight: '800', textAlign: 'center', textShadowColor: '#07180d', textShadowRadius: 3 },
  ratingText: { position: 'absolute', right: 2, top: 27, color: 'rgba(255,255,255,0.78)', fontSize: 7, lineHeight: 9, fontWeight: '900' },
  viewerMark: { position: 'absolute', right: -5, top: 0, width: 15, height: 15, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: '#f7dd42', borderWidth: 1, borderColor: '#8c7400' },
  viewerStar: { color: '#765d00', fontSize: 9, lineHeight: 10, fontWeight: '900' },
});
