import { START_RATING, type Position, type Team } from '@campus-ball/shared';
import type { MatchPlayer, TeamColours } from '@campus-ball/shared/contract';
import type { ReactNode } from 'react';
import { Image } from 'expo-image';
import turfDark from '@/assets/images/pitch-turf-dark.webp';
import turfLight from '@/assets/images/pitch-turf-light.webp';
import jerseyBlack from '@/assets/images/jersey/black.webp';
import jerseyBlue from '@/assets/images/jersey/blue.webp';
import jerseyGreen from '@/assets/images/jersey/green.webp';
import jerseyRed from '@/assets/images/jersey/red.webp';
import jerseyWhite from '@/assets/images/jersey/white.webp';
import jerseyYellow from '@/assets/images/jersey/yellow.webp';
import { Platform, Pressable, StyleSheet, View, type DimensionValue } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { lineupMarkerCoordinates, type LineupMarker } from '@campus-ball/shared/lineup';
import { TEAM_COLOUR_STYLE } from '@/components/lineup/team-colours';
import { useLineupDragGesture } from '@/components/lineup/use-lineup-drag-gesture';
import { useThemePreference } from '@/providers/theme-preference-provider';

const PITCH = '#174a2b';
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
  const { mode } = useThemePreference();
  const assigned = players.filter(isAssigned);
  const ready = generated && assigned.length > 0;
  const density = formationDensity(assigned.length);

  return (
    <View
      accessibilityLabel={editing ? `Manual lineup pitch with ${assigned.length} assigned players` : ready ? `Generated lineup with ${assigned.length} players` : 'Lineup not generated'}
      style={[styles.pitch, !ready && !editing && styles.pitchPending]}>
      {/*
        **Real turf behind the markings — 2026-08-26.** The pitch was a flat `#174a2b` rectangle;
        this is a photograph of mown grass at the same 68:105 proportions.

        **Not softened in post.** An earlier pass blurred the texture to make it read as less
        grassy; it read as a low-quality asset instead, because blur removes detail without
        removing busyness. If the turf is still too busy the fix is a calmer source image, not a
        filter over a detailed one.

        **The lines stay vector on top, deliberately.** Marker positions are percentages that
        assume a true top-down pitch, and `PitchMarkings` draws the boxes those percentages refer
        to. Art carrying its own painted lines could never land on the same figures, so a player
        would drift off the box they are supposed to be standing in. The image supplies grass and
        nothing else.
      */}
      <Image
        source={(mode === 'dark' ? turfDark : turfLight) as never}
        style={styles.turf}
        contentFit="cover"
        transition={0}
      />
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

/**
 * Adapts an assigned player to the shared geometry — see `lineupMarkerCoordinates`.
 *
 * **The maths moved to `@campus-ball/shared/lineup` on 2026-08-26** so the web formation view
 * cannot drift from this one. What stays here is the only part that is genuinely React Native:
 * turning percentages into `DimensionValue` strings.
 */
function markerPosition(player: AssignedPlayer, peers: AssignedPlayer[]): { left: DimensionValue; top: DimensionValue } {
  const toMarker = (candidate: AssignedPlayer): LineupMarker => ({
    id: candidate.id,
    team: candidate.team,
    position: candidate.lineupSlot.position,
    ordinal: candidate.lineupSlot.ordinal,
  });
  const { xPercent, yPercent } = lineupMarkerCoordinates(toMarker(player), peers.map(toMarker));
  return { left: `${xPercent}%`, top: `${yPercent}%` };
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
  const dragGesture = useLineupDragGesture({
    enabled: interaction !== undefined,
    onDrop: interaction?.onDrop,
    onDragStart: interaction?.onDragStart,
    onDragMove: interaction?.onDragMove,
    onDragEnd: interaction?.onDragEnd,
  });
  return (
    <GestureDetector gesture={dragGesture}>
      <Pressable
        accessibilityRole={interaction ? 'button' : undefined}
        accessibilityLabel={`${compactLineupName(player.displayName)}, rating ${player.rating ?? START_RATING}, prefers ${preferredPosition ?? 'no position'}${isViewer ? ', you' : ''}`}
        accessibilityHint={interaction ? 'Press and hold, then drag left or right for precise placement; or tap and then tap a position to append.' : undefined}
        accessibilityState={interaction ? { selected: interaction.selected } : undefined}
        onPress={interaction?.onPress}
        style={[
          styles.markerBox,
          markerBoxStyle[density],
          position,
          interaction?.selected && styles.markerSelected,
          interaction?.dragging && styles.markerDragging,
          Platform.OS === 'web' && interaction && ({ touchAction: 'none' } as never),
        ]}>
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
    </GestureDetector>
  );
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
const JERSEY_ART: Record<TeamColours[Team], unknown> = {
  green: jerseyGreen,
  white: jerseyWhite,
  blue: jerseyBlue,
  red: jerseyRed,
  yellow: jerseyYellow,
  black: jerseyBlack,
};

/**
 * **The empty shirt a drop zone shows — CV-184.** Exported from here, rather than redrawn in the
 * editor, so the promised shirt and the placed one are the same artwork. Opacity and the outline
 * are the caller's: this only guarantees the shape and the team's colour are right.
 */
export function GhostJersey({ colour }: { colour: TeamColours[Team] }) {
  return <Image source={JERSEY_ART[colour] as never} style={styles.jerseyArt} contentFit="contain" />;
}

function Jersey({ colour, number }: { colour: TeamColours[Team]; number?: number | null }) {
  const colours = TEAM_COLOUR_STYLE[colour];
  return (
    <View aria-hidden style={styles.jersey}>
      <Image source={JERSEY_ART[colour] as never} style={styles.jerseyArt} contentFit="contain" />
      {number !== null && number !== undefined && (
        <ThemedText style={[styles.jerseyNumber, { color: colours.number }]}>{number}</ThemedText>
      )}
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
  // Behind the markings and the markers, filling the pitch box exactly.
  turf: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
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
