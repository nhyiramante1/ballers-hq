import type { Position, Team } from '@campus-ball/shared';
import { lineupBalance, unevenSidesNote } from '@campus-ball/shared/lineup';
import type { LineupAssignment, MatchPlayer, TeamColour, TeamColours } from '@campus-ball/shared/contract';
import { countsAsConfirmed } from '@campus-ball/shared/match-rules';
import { router, useLocalSearchParams } from 'expo-router';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Platform, Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';

import { DragPreviewLayer } from '@/components/lineup/drag-preview-layer';
import { FormationPitch, GhostJersey, compactLineupName } from '@/components/lineup/formation-pitch';
import { TEAM_COLOUR_OPTIONS, TEAM_COLOUR_STYLE } from '@/components/lineup/team-colours';
import { TeamSummaryHeading } from '@/components/lineup/team-summary-heading';
import { useLineupDragGesture } from '@/components/lineup/use-lineup-drag-gesture';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { BackButton } from '@/components/ui/back-button';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useMatch } from '@/hooks/use-match';
import { angledBand, projectedMarkerPoint } from '@/view-models/angled-pitch';
import { editablePlayers, editableTeams, viewedSquadId } from '@/view-models/lineup-view';
import { lineupEditorLabel } from '@/lib/lineup-label';
import { useTheme } from '@/hooks/use-theme';
import { loadFailureMessage } from '@/view-models/load-failure';
import { lineupIsProvisional } from '@/view-models/match';
import { lineupEditingOpen, lineupGraceNotice } from '@/view-models/live-match';
import {
  dragGhostPoint,
  lineupDropPlacement,
  lineupInsertionAnchorPlayerId,
  editorDropSlot,
  initialAssignments,
  lineupEditorState,
  lineupTargetKey,
  lineupTargetKeyAt,
  normalizeLineupAssignments,
  placeLineupPlayer,
  type LineupTarget as Target,
  type LineupTargetRects as TargetRects,
  type ViewportRect as Rect,
} from '@/view-models/lineup-editor';

const positions: Position[] = ['gk', 'def', 'mid', 'fwd'];
const teams: Team[] = ['a', 'b'];
const positionLabel: Record<Position, string> = { gk: 'GK', def: 'DEF', mid: 'MID', fwd: 'ATT' };
const DRAG_GHOST_WIDTH = 164;
const DRAG_GHOST_TOP_OFFSET = 12;

type TargetRefs = Record<string, View | null>;
type HoveredPlacement = {
  surface: 'pitch' | 'section';
  target: Target;
  insertionIndex: number;
};

function previewPlayers(players: MatchPlayer[], assignments: LineupAssignment[]): MatchPlayer[] {
  const byPlayer = new Map(assignments.map((assignment) => [assignment.playerId, assignment]));
  return players.map((player) => {
    const assignment = byPlayer.get(player.id);
    return { ...player, team: assignment?.team ?? null, lineupSlot: assignment?.slot ?? null };
  });
}

function measure(view: View | null): Promise<Rect | null> {
  return new Promise((resolve) => {
    if (!view) { resolve(null); return; }
    view.measureInWindow((x, y, width, height) => resolve({ x, y, width, height }));
  });
}

async function measureTargets(refs: TargetRefs, surface: 'pitch' | 'section'): Promise<TargetRects> {
  const entries = await Promise.all(teams.flatMap((team) => positions.map(async (position) => {
    const target = { team, position };
    const key = lineupTargetKey(target);
    return [`${surface}:${key}`, await measure(refs[key] ?? null)] as const;
  })));
  const rects: TargetRects = {};
  for (const [key, rect] of entries) {
    if (rect) rects[key] = rect;
  }
  return rects;
}

function teamCardColors(colour?: TeamColour) {
  if (!colour) return null;
  const style = TEAM_COLOUR_STYLE[colour];
  return { backgroundColor: style.card, borderColor: style.border, textColor: style.text, mutedColor: style.muted };
}

function preferredPositionCopy(player: MatchPlayer): string {
  const preferred = player.preferredPositions ?? [];
  return preferred.length > 0
    ? `Pref · ${preferred.map((position) => positionLabel[position]).join(' / ')}`
    : 'No position preference';
}

function DraggablePlayerCard({
  player,
  subtitle,
  selected,
  onPress,
  onDrop,
  onDragStart,
  onDragMove,
  onDragEnd,
  dragging,
  colour,
  fullWidth = false,
  slotPosition,
}: {
  player: MatchPlayer;
  subtitle: string;
  selected: boolean;
  onPress: () => void;
  onDrop: (pageX: number, pageY: number) => void;
  onDragStart: (pageX: number, pageY: number) => void;
  onDragMove: (pageX: number, pageY: number) => void;
  onDragEnd: () => void;
  dragging: boolean;
  colour?: TeamColour;
  fullWidth?: boolean;
  /** Set on a team-sheet row: the slot the player occupies, so an out-of-position player is flagged. */
  slotPosition?: Position;
}) {
  const theme = useTheme();
  const dragGesture = useLineupDragGesture({ onDrop, onDragStart, onDragMove, onDragEnd });
  const teamColors = teamCardColors(colour);
  /**
   * **A team-sheet row, not a slab — owner, 2026-09-15: "this part of the team management is not the
   * best looking".** Every placed player was a full-width block in the team colour repeating the pitch
   * above it, and "PREF · DEF" read the same whether the player was in position or not. A placed row is
   * now a slim neutral line with the team colour as a thin edge; it only speaks up, in amber, when the
   * player stands outside the positions they listed.
   */
  if (slotPosition !== undefined) {
    const preferred = player.preferredPositions ?? [];
    const outOfPosition = preferred.length > 0 && !preferred.includes(slotPosition);
    return (
      <GestureDetector gesture={dragGesture}>
        <View style={[styles.sheetRowWrap, dragging && styles.dragSource, Platform.OS === 'web' && ({ touchAction: 'none' } as never)]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${compactLineupName(player.displayName)}, ${subtitle}${outOfPosition ? ', out of position' : ''}`}
            accessibilityHint="Press and hold, then drag to move; or tap and then tap a section to append."
            accessibilityState={{ selected }}
            onPress={onPress}
            style={({ pressed }) => [
              styles.sheetRow,
              {
                borderColor: selected ? '#f7dd42' : theme.border,
                backgroundColor: selected ? theme.backgroundSelected : theme.backgroundElement,
                borderLeftColor: teamColors?.borderColor ?? theme.primary,
              },
              pressed && styles.pressed,
            ]}>
            <ThemedText type="caption" themeColor="textSecondary" style={styles.sheetNumber}>
              {player.jerseyNo != null ? `#${player.jerseyNo}` : ''}
            </ThemedText>
            <ThemedText numberOfLines={1} style={[styles.playerName, styles.sheetName]}>{compactLineupName(player.displayName)}</ThemedText>
            {outOfPosition && (
              <ThemedText type="caption" themeColor="warning" numberOfLines={1}>
                {`prefers ${preferred.map((position) => positionLabel[position]).join('/')}`}
              </ThemedText>
            )}
          </Pressable>
        </View>
      </GestureDetector>
    );
  }

  return (
    <GestureDetector gesture={dragGesture}>
      <View
        style={[
          styles.dragCard,
          fullWidth && styles.sectionDragCard,
          dragging && styles.dragSource,
          Platform.OS === 'web' && ({ touchAction: 'none' } as never),
        ]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${compactLineupName(player.displayName)}, ${subtitle}`}
          accessibilityHint="Press and hold, then drag left or right for precise placement; or tap and then tap a section to append."
          accessibilityState={{ selected }}
          onPress={onPress}
          style={({ pressed }) => [
            styles.player,
            teamColors
              ? {
                  borderColor: selected ? '#f7dd42' : teamColors.borderColor,
                  backgroundColor: teamColors.backgroundColor,
                  borderLeftWidth: 6,
                }
              : { borderColor: selected ? theme.primary : theme.border, backgroundColor: selected ? theme.backgroundSelected : theme.backgroundElement },
            pressed && styles.pressed,
          ]}>
          <ThemedText numberOfLines={1} style={[styles.playerName, teamColors && { color: teamColors.textColor }]}>{compactLineupName(player.displayName)}</ThemedText>
          <ThemedText type="caption" themeColor={teamColors ? undefined : 'textSecondary'} style={teamColors && { color: teamColors.mutedColor }}>{subtitle}</ThemedText>
        </Pressable>
      </View>
    </GestureDetector>
  );
}

export default function LineupEditorScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const matchId = typeof params.id === 'string' ? params.id : '';
  const theme = useTheme();
  const { match, viewerId, loading, pending, error, saveLineup, saveSideLineup } = useMatch(matchId);
  const [assignments, setAssignments] = useState<LineupAssignment[] | null>(null);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [draggingPlayerId, setDraggingPlayerId] = useState<string | null>(null);
  const [hoveredPlacement, setHoveredPlacement] = useState<HoveredPlacement | null>(null);
  const [builderNotice, setBuilderNotice] = useState<string | null>(null);
  const [dragGhost, setDragGhost] = useState<{ player: MatchPlayer; subtitle: string; colour?: TeamColour } | null>(null);
  const [teamColours, setTeamColours] = useState<TeamColours | null>(null);
  const pitchTargets = useRef<TargetRefs>({});
  const sectionTargets = useRef<TargetRefs>({});
  const dragTargetRects = useRef<TargetRects>({});
  const draggingPlayerIdRef = useRef<string | null>(null);
  const dragGeneration = useRef(0);
  const dragPoint = useRef(new Animated.ValueXY()).current;
  const webDragPoint = useRef<{ x: number; y: number } | null>(null);
  const webDragCleanup = useRef<(() => void) | null>(null);

  useEffect(() => () => webDragCleanup.current?.(), []);

  /**
   * **A drag cut short by the app switcher froze the screen — owner, 2026-09-30.** Dragging from the
   * bench near the bottom edge could swipe iOS into the app switcher mid-drag; Gesture Handler then
   * never reported the end, so the preview layer (a `Modal`, which catches every touch) stayed up over
   * the editor and every button looked dead. Leaving the foreground now cancels the drag outright —
   * iOS reports `inactive` as the switcher swipe begins — and the layer itself ends a stray drag on the
   * next touch (`DragPreviewLayer`'s `onStrayTouch`).
   */
  const endDragRef = useRef(endDrag);
  endDragRef.current = endDrag;
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== 'active' && draggingPlayerIdRef.current !== null) endDragRef.current();
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (match && assignments === null) {
      const sides = editableTeams(match, viewerId);
      const side = match.awaySquad || match.opponentName != null ? (sides[0] ?? 'a') : null;
      setAssignments(initialAssignments(
        side === null ? match.players : editablePlayers(match, viewerId),
        sides,
        (player) => side === null ? player.team : side,
      ));
    }
    if (match && teamColours === null) setTeamColours(match.lineup.teamColours);
  }, [assignments, match, teamColours]);

  /**
   * Owner review 4. In a squad match a player's side is fixed by their persisted squad, and the
   * server refuses a cross-side move outright — so the editor offers one side's bands and one
   * squad's players, rather than advertising a drop that can only fail.
   */
  const editable = useMemo(
    () => (match ? editableTeams(match, viewerId) : ['a', 'b'] as ('a' | 'b')[]),
    [match, viewerId],
  );
  const eligible = useMemo(
    () => (match ? editablePlayers(match, viewerId).filter(countsAsConfirmed) : []),
    [match, viewerId],
  );
  /**
   * **One editable side means one pitch — owner review 4.** There is no opposing half to arrange,
   * so the squad takes the whole pitch and it is seen from behind the goal, the same drawing the
   * match screen gives a hidden opponent.
   */
  const angled = editable.length === 1;
  const assignedIds = useMemo(() => new Set(assignments?.map((assignment) => assignment.playerId) ?? []), [assignments]);
  const unassigned = eligible.filter((player) => !assignedIds.has(player.id));
  const complete = eligible.length > 0 && unassigned.length === 0;
  const preview = useMemo(
    () => match && assignments ? previewPlayers(match.players, assignments) : [],
    [assignments, match],
  );
  /**
   * **Codex Third's P1: the view-model was right and the screen did not consume it.**
   *
   * `editableTeams` already said which side this controller owns, but the pitch received every
   * assigned player and offered an interaction for each — so once both squads had placements, the
   * opponent's markers stayed visible and draggable on a pitch claiming to be one side's. Dropping
   * one into the only mounted bands created exactly the cross-side assignment the server refuses.
   *
   * **Their assignments are not discarded** — `preview` still carries them into the save payload;
   * they are simply not drawn on, or offered by, this pitch.
   */
  const teamCounts = teams.map((team) => assignments?.filter((assignment) => assignment.team === team).length ?? 0);
  const balanced = Math.abs((teamCounts[0] ?? 0) - (teamCounts[1] ?? 0)) <= 1;

  const editorState = lineupEditorState({
    editable,
    assignments,
    complete,
    balanced,
    angled,
    hovered: hoveredPlacement,
    playerInHand: draggingPlayerId ?? selectedPlayerId,
    project: projectedMarkerPoint,
  });
  const shownIds = new Set(editorState.shownPlayers);
  const shownPlayers = useMemo(
    () => preview.filter((player) => player.team === null || shownIds.has(player.id)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [preview, editorState.shownPlayers.join(',')],
  );
  /**
   * **CV-168. The screen has to stop calling its least-bad attempt "balanced" without saying so.**
   *
   * **Owner, on a nine-player match:** *"by ratings this doesn't seem like a balanced lineup?"* He
   * was computing the per-side averages by hand, because the screen showed a player count and
   * nothing else. The solver had in fact hit the best split the roster allows — the four strongest
   * players were already together on the four-man side and it still trailed by 48 — so there was
   * nothing to fix in the arithmetic and everything to fix in what the screen claimed.
   *
   * Shows the numbers rather than a verdict, for the reason `lineupBalance` returns numbers: any
   * "too lopsided" threshold would be invented here and then read as a fact about the teams.
   */
  const strength = useMemo(() => {
    if (!assignments || !match) return null;
    const ratingOf = new Map(match.players.map((entry) => [entry.id, entry.rating ?? null]));
    return lineupBalance(assignments.map((assignment) => ({
      team: assignment.team,
      rating: ratingOf.get(assignment.playerId) ?? null,
    })));
  }, [assignments, match]);
  /**
   * The one line the screen says about an uneven split — CV-173.
   *
   * **The sentence is built in shared and asserted there**, because two rounds of this item shipped
   * false copy while their tests passed: both pinned a classification and neither pinned the words.
   * The string a person reads is the thing that can be wrong, so it is the thing under test.
   *
   * **It deliberately does not rank the two averages.** The owner's complaint was that two averages
   * side by side invite the wrong reading — naming the handicap answers that, and saying which is
   * higher is an extra claim that was false in the editor twice over.
   */
  const unevenNote = strength === null || teamColours === null
    ? null
    : unevenSidesNote(strength, (team) => TEAM_COLOUR_STYLE[teamColours[team]].label);
  const saveReady = editorState.saveReady;

  /**
   * **The bench — owner, 2026-09-22.** Nine players and a seven-a-side means two of them start off.
   * A benched player keeps their place in the squad and loses only their slot, which is exactly what
   * an empty `slot` means everywhere else in the product.
   */
  function benchPlayer(playerId: string) {
    if (!assignments) return;
    setAssignments(assignments.filter((assignment) => assignment.playerId !== playerId));
    setSelectedPlayerId(null);
  }

  /**
   * **A substitution is one move, not two.** Taking one player off and putting another on as
   * separate edits would leave a side a player short in between — and, once this screen is used
   * during a match, would publish that gap to everyone watching. The pair exchange in a single
   * state change, so the lineup goes from eleven to eleven.
   */
  function swapWithBenched(benchedPlayerId: string, placedPlayerId: string) {
    if (!assignments) return;
    setAssignments(assignments.map((assignment) => assignment.playerId === placedPlayerId
      ? { ...assignment, playerId: benchedPlayerId }
      : assignment));
    setSelectedPlayerId(null);
  }

  function placePlayer(playerId: string, target: Target, insertionIndex?: number) {
    if (!assignments) return;
    setAssignments(placeLineupPlayer(assignments, playerId, target, insertionIndex));
    setSelectedPlayerId(null);
    setBuilderNotice(null);
  }

  function dropPlayer(playerId: string, pageX: number, pageY: number) {
    // AppState/stray-touch cancellation clears this ref synchronously. Gesture Handler may still
    // deliver the interrupted gesture's late `onEnd`; it must not turn a cancelled drag into a
    // placement after the app returns from the switcher.
    if (draggingPlayerIdRef.current !== playerId) return;
    const point = Platform.OS === 'web' && webDragPoint.current
      ? webDragPoint.current
      : { x: pageX, y: pageY };
    const placement = assignments
      ? lineupDropPlacement(dragTargetRects.current, assignments, playerId, point.x, point.y)
      : null;
    if (!placement) {
      setBuilderNotice('Drop the player inside a labelled pitch zone.');
      return;
    }
    placePlayer(playerId, placement.target, placement.insertionIndex);
  }

  async function beginDrag(
    player: MatchPlayer,
    subtitle: string,
    pageX: number,
    pageY: number,
    colour?: TeamColour,
  ) {
    const generation = ++dragGeneration.current;
    console.info('[lineup-drag] started', { matchId, playerId: player.id, generation });
    dragPoint.setValue(dragGhostPoint(pageX, pageY, DRAG_GHOST_WIDTH, DRAG_GHOST_TOP_OFFSET));
    webDragPoint.current = { x: pageX, y: pageY };
    webDragCleanup.current?.();
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const trackPointer = (event: PointerEvent) => {
        webDragPoint.current = { x: event.clientX, y: event.clientY };
        moveDrag(event.clientX, event.clientY);
      };
      const stopTracking = () => {
        window.removeEventListener('pointermove', trackPointer, true);
        window.removeEventListener('pointerup', stopTracking, true);
        window.removeEventListener('pointercancel', stopTracking, true);
        if (webDragCleanup.current === stopTracking) webDragCleanup.current = null;
      };
      window.addEventListener('pointermove', trackPointer, true);
      window.addEventListener('pointerup', stopTracking, true);
      window.addEventListener('pointercancel', stopTracking, true);
      webDragCleanup.current = stopTracking;
    }
    setDragGhost({ player, subtitle, colour });
    const playerId = player.id;
    draggingPlayerIdRef.current = playerId;
    setDraggingPlayerId(playerId);
    setHoveredPlacement(null);
    const [pitchRects, sectionRects] = await Promise.all([
      measureTargets(pitchTargets.current, 'pitch'),
      measureTargets(sectionTargets.current, 'section'),
    ]);
    if (dragGeneration.current === generation) {
      dragTargetRects.current = { ...pitchRects, ...sectionRects };
      console.info('[lineup-drag] targets measured', {
        matchId,
        playerId,
        generation,
        targetCount: Object.keys(dragTargetRects.current).length,
      });
    }
  }

  function moveDrag(pageX: number, pageY: number) {
    webDragPoint.current = { x: pageX, y: pageY };
    dragPoint.setValue(dragGhostPoint(pageX, pageY, DRAG_GHOST_WIDTH, DRAG_GHOST_TOP_OFFSET));
    const surfaceKey = lineupTargetKeyAt(dragTargetRects.current, pageX, pageY);
    const playerId = draggingPlayerIdRef.current;
    const placement = assignments && playerId
      ? lineupDropPlacement(dragTargetRects.current, assignments, playerId, pageX, pageY)
      : null;
    const surface: HoveredPlacement['surface'] | null = surfaceKey?.startsWith('pitch:')
      ? 'pitch'
      : surfaceKey?.startsWith('section:')
        ? 'section'
        : null;
    const next: HoveredPlacement | null = placement && surface ? { ...placement, surface } : null;
    setHoveredPlacement((current) => {
      const unchanged = current?.surface === next?.surface
        && current?.target.team === next?.target.team
        && current?.target.position === next?.target.position
        && current?.insertionIndex === next?.insertionIndex;
      if (!unchanged) {
        console.info('[lineup-drag] placement changed', { matchId, from: current, to: next });
      }
      return unchanged ? current : next;
    });
  }

  function endDrag() {
    dragGeneration.current += 1;
    console.info('[lineup-drag] ended', {
      matchId,
      playerId: draggingPlayerId,
      hoveredPlacement,
      nextGeneration: dragGeneration.current,
    });
    webDragCleanup.current?.();
    draggingPlayerIdRef.current = null;
    setDraggingPlayerId(null);
    setDragGhost(null);
    setHoveredPlacement(null);
    dragTargetRects.current = {};
    webDragPoint.current = null;
  }

  function pressTarget(target: Target) {
    if (!selectedPlayerId) {
      setBuilderNotice('Select a player first, then choose a pitch zone or section.');
      return;
    }
    placePlayer(selectedPlayerId, target);
  }

  async function save() {
    if (!match || !assignments || !teamColours || !saveReady || !lineupEditingOpen(match, new Date())) return;
    /**
     * **A squad match saves only the viewer's side — owner, 2026-09-21:** "it doesn't seem to save
     * when I go back". The editor holds one squad's players, and the whole-match save demands every
     * confirmed player on both sides, so against an opponent that keeps its lineup private it was
     * refused as "the roster changed" and nothing moved. The side save is the endpoint built for it.
     */
    const sideSquadId = viewedSquadId(match, viewerId);
    const saved = match.awaySquad && match.squadMatchSettings
      ? await saveSideLineup({
        sideSquadId,
        expectedRevision: match.lineup.revision,
        expectedSettingsRevision: match.squadMatchSettings.revision,
        assignments: assignments.filter((assignment) =>
          match.players.some((player) => player.id === assignment.playerId && player.squadId === sideSquadId)),
      })
      : await saveLineup({ expectedRevision: match.lineup.revision, assignments, teamColours });
    if (saved) router.back();
  }

  if (loading) return <Screen placeholder><ThemedText>Loading lineup…</ThemedText></Screen>;
  if (!match || !assignments || !teamColours) return <Screen><BackButton /><ThemedText type="section">Lineup unavailable</ThemedText></Screen>;
  if (!lineupEditingOpen(match, new Date())) return <Screen><BackButton /><ThemedText type="section">The lineup is closed.</ThemedText></Screen>;
  if (!(match.viewer.canEditLineup ?? match.viewer.isHost)) return <Screen><BackButton /><ThemedText type="section">Only the match host, squad owner, or squad manager can edit this lineup.</ThemedText></Screen>;

  const dragPreview = (
    <View
      pointerEvents="none"
      style={[styles.dragOverlay, Platform.OS === 'web' && ({ position: 'fixed' } as never)]}>
      {dragGhost && (
        <Animated.View
          accessibilityElementsHidden
          style={[
            styles.dragGhost,
            {
              borderColor: teamCardColors(dragGhost.colour)?.borderColor ?? theme.primary,
              backgroundColor: teamCardColors(dragGhost.colour)?.backgroundColor ?? theme.backgroundSelected,
              transform: dragPoint.getTranslateTransform(),
            },
          ]}>
          <ThemedText numberOfLines={1} style={[styles.playerName, dragGhost.colour && { color: teamCardColors(dragGhost.colour)?.textColor }]}>{compactLineupName(dragGhost.player.displayName)}</ThemedText>
          <ThemedText type="caption" themeColor={dragGhost.colour ? undefined : 'textSecondary'} style={dragGhost.colour && { color: teamCardColors(dragGhost.colour)?.mutedColor }}>{dragGhost.subtitle}</ThemedText>
        </Animated.View>
      )}
    </View>
  );

  /**
   * **Nothing is drawn on the pitch until a player is in hand — owner 2026-08-24.** The bands are
   * drop targets: with no card selected there is nothing to drop, so their borders and the
   * GK/DEF/MID/ATT labels are decoration sitting on top of the real pitch markings. They stay
   * *mounted* either way — `pitchTargets` measures these very views to resolve a drop — so this
   * governs visibility only, never presence.
   */
  const placing = selectedPlayerId !== null || draggingPlayerId !== null;
  const selectedPlayer = eligible.find((player) => player.id === selectedPlayerId) ?? null;
  const hoveredTargetKey = hoveredPlacement ? lineupTargetKey(hoveredPlacement.target) : null;
  /**
   * CV-184, second pass. One shirt, only where the finger is, and only while it is over the pitch.
   * The owner rejected a shirt in every band: it advertised a default nobody had chosen.
   */
  const dropSlot = editorDropSlot({ assignments, draggingPlayerId, selectedPlayerId, hoveredPlacement });

  return (
    <GestureHandlerRootView style={styles.gestureRoot}>
      <Screen scrollEnabled={draggingPlayerId === null}>
      <View style={styles.header}>
        <BackButton />
        <ThemedText type="caption" themeColor="primary">
          {lineupEditorLabel(match.lineup)}
        </ThemedText>
      </View>
      <ThemedText type="title">{match.opponentName != null ? 'Build our lineup' : 'Build the teams'}</ThemedText>
      {lineupGraceNotice(match, new Date()) && (
        <ThemedText type="small" themeColor="textSecondary">{lineupGraceNotice(match, new Date())}</ThemedText>
      )}
      {lineupIsProvisional(match) && (
        <ThemedText type="small" themeColor="warning">
          Provisional lineup · it can change as confirmations change before lock.
        </ThemedText>
      )}
      <ThemedText themeColor="textSecondary">
        {eligible.length === 0
          /*
            **Nobody to place is a state, not a zero — owner, 2026-09-14.** "0 left" above an empty
            player list read as a broken screen. Only confirmed players can be placed, so say that.
          */
          ? 'None of your players have confirmed yet. Players appear here to place once they are in.'
          : complete
          ? 'Press and hold a player, then drag left or right within a pitch zone or team section to set their order. Tapping a section appends.'
          : angled
            /*
              One side means there is no team to choose — only where on the pitch each player
              stands. Telling a squad to "assign every player to Green or White" when White is the
              opposition is an instruction they cannot follow.
            */
            ? `Give every player a pitch section. Press and hold a card to drag it. ${unassigned.length} left.`
            : `Assign every player to Green or White and a pitch section. Press and hold a card to drag it. ${unassigned.length} left.`}
      </ThemedText>

      <View style={[styles.colourEditor, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
        <ThemedText type="caption" themeColor="textSecondary">TEAM COLOURS</ThemedText>
        {teams.filter((team) => editable.includes(team)).map((team) => {
          const selected = teamColours[team];
          const other = teamColours[team === 'a' ? 'b' : 'a'];
          return (
            <View key={team} style={styles.colourRow}>
              <View style={styles.colourLabel}>
                <View style={[styles.teamSwatch, { backgroundColor: TEAM_COLOUR_STYLE[selected].jersey, borderColor: TEAM_COLOUR_STYLE[selected].border }]} />
                {/* A squad match names the squad; "Team 2" meant nothing to the away side (owner, 2026-09-14). */}
                <ThemedText type="smallBold">
                  {angled && (match.awaySquad || match.opponentName != null)
                    ? (viewedSquadId(match, viewerId) === match.squad.id ? match.squad.name : match.awaySquad?.name ?? match.squad.name)
                    : `Team ${team === 'a' ? '1' : '2'}`} · {TEAM_COLOUR_STYLE[selected].label}
                </ThemedText>
              </View>
              <View style={styles.colourOptions}>
                {TEAM_COLOUR_OPTIONS.map((option) => {
                  const isSelected = option.value === selected;
                  const unavailable = option.value === other;
                  return (
                    <Pressable
                      key={option.value}
                      accessibilityRole="button"
                      accessibilityLabel={`Set team ${team === 'a' ? '1' : '2'} colour to ${option.label}`}
                      accessibilityState={{ selected: isSelected, disabled: unavailable }}
                      disabled={unavailable}
                      onPress={() => setTeamColours((current) => current ? { ...current, [team]: option.value } : current)}
                      style={[
                        styles.colourChoice,
                        { borderColor: isSelected ? theme.primary : theme.border, opacity: unavailable ? 0.22 : 1 },
                      ]}>
                      <View style={[styles.colourDot, { backgroundColor: option.jersey, borderColor: option.border }]} />
                    </Pressable>
                  );
                })}
              </View>
            </View>
          );
        })}
      </View>

      {/*
        **The way out — owner 2026-08-24: "no way to exit the lines view… I thought tapping
        elsewhere on the screen would do it".** Selecting a card now changes the whole pitch, so
        it needs a visible exit. There was only a passive line of text, and it sat *below* the
        team lists — the same scroll-to-the-bottom problem the opt-back-in control had.
        It belongs directly above the pitch it describes, where you are already looking.
      */}
      {selectedPlayer && (
        <View style={[styles.placingBar, { borderColor: theme.primary }]}>
          <ThemedText type="small" themeColor="primary" numberOfLines={1} style={styles.placingText}>
            Placing {compactLineupName(selectedPlayer.displayName)} — tap a section
          </ThemedText>
          <ActionButton label="Cancel" tone="secondary" onPress={() => setSelectedPlayerId(null)} />
        </View>
      )}

      <FormationPitch
        angled={angled}
        players={shownPlayers}
        viewerId={viewerId}
        generated={match.lineup.generatedAt !== null}
        editing
        teamColours={teamColours}
        playerInteraction={(player) => ({
          selected: selectedPlayerId === player.id,
          dragging: draggingPlayerId === player.id,
          onPress: () => setSelectedPlayerId((selected) => selected === player.id ? null : player.id),
          onDrop: (x, y) => dropPlayer(player.id, x, y),
          onDragStart: (x, y) => {
            void beginDrag(
              player,
              preferredPositionCopy(player),
              x,
              y,
              player.team ? teamColours[player.team] : undefined,
            );
          },
          onDragMove: moveDrag,
          onDragEnd: endDrag,
        })}
        overlay={(
          <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
            {/*
              Catches the "tap away to cancel" instinct. First child, so the bands render on top
              of it and still place; `FormationPitch` draws the player markers *after* the
              overlay, so they stay above this too and keep their own taps. Only mounted while
              placing, so it never sits between a finger and the pitch the rest of the time.
            */}
            {placing && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancel placing"
                onPress={() => setSelectedPlayerId(null)}
                style={StyleSheet.absoluteFill}
              />
            )}
            {pitchZoneLayout.filter(({ target }) => editable.includes(target.team)).map(({ target, top, height }) => {
              /**
               * Projected when the pitch is. The editor resolves a drop by measuring these very
               * views, and takes the insertion point from the touch's proportion across the
               * measured rect — so putting a band where the projection puts it leaves both the hit
               * test and the insertion index working untouched.
               */
              const band = angled
                ? angledBand({
                  topPercent: Number.parseFloat(top),
                  heightPercent: Number.parseFloat(height),
                }, target.team)
                : null;
              const key = lineupTargetKey(target);
              const active = draggingPlayerId !== null && hoveredTargetKey === key;
              return (
                <Pressable
                  key={key}
                  ref={(view) => { pitchTargets.current[key] = view; }}
                  accessibilityRole="button"
                  accessibilityLabel={`Place selected player in ${TEAM_COLOUR_STYLE[teamColours[target.team]].label} ${positionLabel[target.position]}`}
                  onPress={() => pressTarget(target)}
                  style={({ pressed }) => [
                    styles.pitchZone,
                    band !== null && {
                      left: `${band.leftPercent}%`,
                      right: undefined as never,
                      width: `${band.widthPercent}%`,
                    },
                    {
                      top: band ? `${band.topPercent}%` : top,
                      height: band ? `${band.heightPercent}%` : height,
                      borderColor: active ? '#f7dd42' : placing ? 'rgba(255,255,255,0.42)' : 'transparent',
                      backgroundColor: active ? 'rgba(247,221,66,0.13)' : 'transparent',
                    },
                    pressed && styles.zonePressed,
                  ]}>
                  {placing && <ThemedText style={styles.zoneLabel}>{positionLabel[target.position]}</ThemedText>}
                </Pressable>
              );
            })}
            {dropSlot !== null && (() => {
              /**
               * **Through the same projection the marker uses.** The shirt was drawn from flat
               * coordinates while bands and markers were projected, so it stopped marking where the
               * drop would land — the exact drift CV-184's shared placement helper exists to
               * prevent, reintroduced in a second dimension.
               */
              const shown = editorState.dropPoint ?? projectedMarkerPoint(dropSlot, dropSlot.target.team, angled);
              return (
                <View
                  pointerEvents="none"
                  style={[
                    styles.dropSlot,
                    { left: `${shown.xPercent}%`, top: `${shown.yPercent}%` },
                    shown.scale !== 1 && { transform: [{ scale: shown.scale }] },
                  ]}>
                  <GhostJersey colour={teamColours[dropSlot.target.team]} />
                </View>
              );
            })()}
          </View>
        )}
      />

      {/*
        **Directly under the pitch — owner, 2026-09-30:** *"the bench should show before the list of players on
        the pitch."* It sat below both team lists, so dragging a sub up meant starting at the very bottom edge of
        the phone — where a swipe opens the app switcher. Beside the pitch it is a short drag, and the notice
        its buttons write to comes with it.
      */}
      {/*
        **The bench — owner, 2026-09-22: "say the match needs 7 a side and one team has 9".**

        Everybody confirmed and not on the pitch is here, which is the same thing an empty slot has
        always meant; the section only gives it a name and somewhere to stand. It shows even when
        it is empty, because a manager arriving to make a substitution should not have to discover
        that the place they are looking for appears only once somebody is in it.

        **Two ways on, both one tap.** Tap a benched player and then a pitch zone or a section to
        place them; or tap a benched player and then someone already on, which **swaps** the pair in
        a single change — see `swapWithBenched` for why a substitution must not be two edits.
      */}
      <View style={styles.sectionHeading}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Move the selected player to the bench"
          accessibilityHint="Select a player who is on the pitch, then press this to bench them."
          onPress={() => {
            if (selectedPlayerId === null) {
              setBuilderNotice('Select a player on the pitch first, then press Bench.');
              return;
            }
            if (!assignedIds.has(selectedPlayerId)) {
              setBuilderNotice('That player is already on the bench.');
              return;
            }
            benchPlayer(selectedPlayerId);
          }}
          style={styles.benchHeadingPress}>
          <ThemedText type="section">Bench</ThemedText>
        </Pressable>
        <ThemedText type="small" themeColor="textSecondary">
          {unassigned.length === 0
            ? 'Everyone confirmed is on the pitch'
            : selectedPlayerId !== null && !assignedIds.has(selectedPlayerId)
              ? 'Tap a player on the pitch to swap them on'
              : `${unassigned.length} waiting · tap one, then a pitch zone`}
        </ThemedText>
      </View>
      <View style={styles.playerPool}>
        {unassigned.map((player) => (
          <DraggablePlayerCard
            key={player.id}
            player={player}
            subtitle={`${player.jerseyNo == null ? '' : `#${player.jerseyNo} · `}${preferredPositionCopy(player)}`}
            selected={selectedPlayerId === player.id}
            dragging={draggingPlayerId === player.id}
            onPress={() => setSelectedPlayerId((selected) => selected === player.id ? null : player.id)}
            onDrop={(x, y) => dropPlayer(player.id, x, y)}
            onDragStart={(x, y) => { void beginDrag(player, `${player.jerseyNo == null ? '' : `#${player.jerseyNo} · `}${preferredPositionCopy(player)}`, x, y); }}
            onDragMove={moveDrag}
            onDragEnd={endDrag}
          />
        ))}
      </View>

      {builderNotice && <ThemedText type="small" themeColor="warning">{builderNotice}</ThemedText>}

      {/*
        **CV-173. The explanation moves to where the numbers are.**

        **Owner, third time asking:** *"I am not sure this distribution still seems fair."* CV-168
        already answered it in words — and put the words **112 lines of JSX below the averages**,
        after every player card, so on a 9-player match you scroll the whole lineup to reach them.
        The two averages are read together at the top; the reason was a screen away.

        **This file already learned that, and I did not read it.** The pitch's exit control carries
        the note: *"There was only a passive line of text, and it sat below the team lists — the
        same scroll-to-the-bottom problem… It belongs directly above the pitch it describes, where
        you are already looking."* Same screen, same owner, same mistake.

        **Above the whole `!complete` ternary** rather than inside the cards: `styles.teams` is a
        `flexDirection: 'row'`, so a sentence cannot live in it, and the team headings themselves
        are CV-172's to change.
      */}
      {complete && balanced && unevenNote !== null && (
        <ThemedText type="small" themeColor="textSecondary">{unevenNote}</ThemedText>
      )}

      <View style={styles.teams}>
          {teams.filter((team) => editable.includes(team)).map((team) => (
            <View
              key={team}
              style={[
                styles.team,
                // **Outline, not a slab — owner 2026-08-24: "colour swaps from card to background".**
                // The panel used to be filled with the same `card` colour the player cards use, so
                // the cards were the exact shade of the thing behind them and only a border kept
                // them apart. Unfilling the panel makes the cards the only filled elements, which
                // is the right way round: the cards are the content, the panel is just the boundary.
                { borderColor: TEAM_COLOUR_STYLE[teamColours[team]].border },
              ]}>
              <TeamSummaryHeading
                label={angled && (match.awaySquad || match.opponentName != null)
                  ? (viewedSquadId(match, viewerId) === match.squad.id ? match.squad.name : match.awaySquad?.name ?? match.squad.name)
                  : TEAM_COLOUR_STYLE[teamColours[team]].label}
                isSquadName={angled && (match.awaySquad != null || match.opponentName != null)}
                playerCount={teamCounts[team === 'a' ? 0 : 1] ?? 0}
                average={strength?.[team].average ?? null}
                jerseyColour={TEAM_COLOUR_STYLE[teamColours[team]].jersey}
                borderColour={TEAM_COLOUR_STYLE[teamColours[team]].border}
              />
              {positions.map((position) => {
                const target = { team, position };
                const key = lineupTargetKey(target);
                const rows = assignments
                  .filter((assignment) => assignment.team === team && assignment.slot.position === position)
                  .sort((left, right) => left.slot.ordinal - right.slot.ordinal || left.playerId.localeCompare(right.playerId));
                const active = draggingPlayerId !== null && hoveredTargetKey === key;
                const insertionIndex = active && hoveredPlacement?.surface === 'section'
                  ? hoveredPlacement.insertionIndex
                  : null;
                const insertionAnchorPlayerId = insertionIndex !== null && draggingPlayerId
                  ? lineupInsertionAnchorPlayerId(assignments, draggingPlayerId, target, insertionIndex)
                  : null;
                return (
                  <View
                    key={key}
                    ref={(view) => { sectionTargets.current[key] = view; }}
                    style={[
                      styles.positionSection,
                      // The middle ring of the three nested boxes. It carried a border *and* a
                      // neutral `backgroundElement` fill, which is what reversed the colour
                      // between the team panel and the cards inside it. It is a labelled group,
                      // not an object — so it draws nothing until it is a live drop target.
                      active && { borderColor: theme.primary, backgroundColor: theme.backgroundSelected },
                    ]}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Move selected player to ${TEAM_COLOUR_STYLE[teamColours[team]].label} ${positionLabel[position]}`}
                      onPress={() => pressTarget(target)}>
                      <View style={styles.sheetHeading}>
                        <ThemedText type="caption" themeColor="textSecondary">{positionLabel[position]}</ThemedText>
                        <View style={[styles.sheetRule, { backgroundColor: theme.border }]} />
                        <ThemedText type="caption" themeColor="textSecondary">{rows.length}</ThemedText>
                      </View>
                    </Pressable>
                    {rows.map((assignment) => {
                      const player = eligible.find((candidate) => candidate.id === assignment.playerId);
                      return player ? (
                        <Fragment key={player.id}>
                          {insertionIndex !== null && insertionAnchorPlayerId === player.id && (
                            <View pointerEvents="none" style={styles.sectionInsertionIndicator} />
                          )}
                          <DraggablePlayerCard
                            player={player}
                            subtitle={preferredPositionCopy(player)}
                            slotPosition={position}
                            fullWidth
                            selected={selectedPlayerId === player.id}
                            dragging={draggingPlayerId === player.id}
                            colour={teamColours[team]}
                            onPress={() => {
                              if (selectedPlayerId !== null && !assignedIds.has(selectedPlayerId)) {
                                swapWithBenched(selectedPlayerId, player.id);
                                return;
                              }
                              setSelectedPlayerId((selected) => selected === player.id ? null : player.id);
                            }}
                            onDrop={(x, y) => dropPlayer(player.id, x, y)}
                            onDragStart={(x, y) => { void beginDrag(player, preferredPositionCopy(player), x, y, teamColours[team]); }}
                            onDragMove={moveDrag}
                            onDragEnd={endDrag}
                          />
                        </Fragment>
                      ) : null;
                    })}
                    {/*
                      The section is a vertical list, not pitch geometry. Its horizontal pointer
                      mapping remains monotonic but approximate; once that mapping chooses an
                      index, this divider shows the exact resulting list slot before release.
                    */}
                    {insertionIndex !== null && insertionAnchorPlayerId === null && (
                      <View pointerEvents="none" style={styles.sectionInsertionIndicator} />
                    )}
                  </View>
                );
              })}
            </View>
          ))}
      </View>

      {/* Balance is an ordinary-match rule; one squad's side has nothing to balance against (owner, 2026-09-15). */}
      {complete && !balanced && !angled && <ThemedText type="small" themeColor="warning">Move players until the teams differ by no more than one.</ThemedText>}
      {/*
        **CV-173 moved this line up beside the averages; it is deliberately not duplicated here.**

        It also dropped *"closest split available leaves N rating points between the teams"*. That
        sentence quantified a gap nobody asked about, and a number presented as a shortfall reads
        as the size of a defect — which is the reading the owner kept arriving at. The reason the
        gap exists is the useful part; the figure is not.
      */}
      {error !== null && <ThemedText themeColor="warning">{loadFailureMessage(error, 'Could not save the lineup.')}</ThemedText>}
      <DragPreviewLayer visible={dragGhost !== null} onStrayTouch={endDrag}>{dragPreview}</DragPreviewLayer>
        <ActionButton label={pending ? 'Saving…' : 'Save lineup'} disabled={pending || !saveReady} onPress={() => { void save(); }} />
      </Screen>
    </GestureHandlerRootView>
  );
}

/**
 * **The eight drop bands, rebalanced — owner-reported 2026-08-24: "the gk section is too long so
 * it squashes the space for the att, mid, def".**
 *
 * It was: `gk 11 · def 14 · mid 10 · fwd 9`. A goalkeeper zone holding **one** player had more
 * room than the attack, and nearly as much as a defence holding several — the band sizes had
 * drifted from how many people stand in them.
 *
 * Now `gk 7 · def 14 · mid 12 · fwd 11`. GK gives up four points, which go to the two bands that
 * carry the most movement during an edit. Mirrored exactly across the halfway line, so the pitch
 * still reads as two symmetrical teams rather than one squeezed end.
 */
const pitchZoneLayout: Array<{ target: Target; top: `${number}%`; height: `${number}%` }> = [
  { target: { team: 'b', position: 'gk' }, top: '2%', height: '7%' },
  { target: { team: 'b', position: 'def' }, top: '10%', height: '14%' },
  { target: { team: 'b', position: 'mid' }, top: '25%', height: '12%' },
  { target: { team: 'b', position: 'fwd' }, top: '38%', height: '11%' },
  { target: { team: 'a', position: 'fwd' }, top: '51%', height: '11%' },
  { target: { team: 'a', position: 'mid' }, top: '63%', height: '12%' },
  { target: { team: 'a', position: 'def' }, top: '76%', height: '14%' },
  { target: { team: 'a', position: 'gk' }, top: '91%', height: '7%' },
];

const styles = StyleSheet.create({
  gestureRoot: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  colourEditor: { gap: Spacing.two, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.two },
  colourRow: { gap: Spacing.one },
  colourLabel: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  colourOptions: { flexDirection: 'row', gap: Spacing.one },
  colourChoice: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderRadius: Radius.pill },
  colourDot: { width: 24, height: 24, borderWidth: 1, borderRadius: Radius.pill },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  playerPool: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, overflow: 'visible' },
  dragCard: { minWidth: 0, flexGrow: 1, flexBasis: '44%' },
  dragSource: { opacity: 0.18 },
  dragOverlay: { position: 'absolute', inset: 0, zIndex: 1000 },
  dragGhost: { position: 'absolute', width: DRAG_GHOST_WIDTH, minHeight: 56, justifyContent: 'center', gap: 2, borderWidth: 2, borderRadius: Radius.md, paddingHorizontal: Spacing.two, paddingVertical: Spacing.one, shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 24 },
  sectionDragCard: { width: '100%', flexGrow: 0, flexBasis: 'auto' },
  player: { minHeight: 52, justifyContent: 'center', gap: 2, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.two, paddingVertical: Spacing.one },
  playerName: { fontSize: 13, lineHeight: 16, fontWeight: '800' },
  sheetRowWrap: { width: '100%' },
  sheetRow: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderLeftWidth: 4, borderRadius: Radius.sm, paddingHorizontal: Spacing.two, paddingVertical: Spacing.one },
  sheetNumber: { minWidth: 26 },
  sheetName: { flex: 1 },
  sheetHeading: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: 2 },
  sheetRule: { flex: 1, height: 1 },
  benchHeadingPress: { paddingVertical: Spacing.one, paddingRight: Spacing.two },
  pitchZone: { position: 'absolute', left: 10, right: 10, alignItems: 'flex-start', justifyContent: 'center', borderWidth: 1, borderRadius: Radius.sm, paddingLeft: Spacing.one },
  /*
    No box. The owner: "I don't want the black box around the shirt / only the shirt." The backing
    existed because a faded shirt on turf takes the turf's colour; a shadow separates it from the
    grass instead, and the shirt itself can stay near-opaque now that it only appears under the
    finger rather than eight at a time.
  */
  dropSlot: {
    position: 'absolute',
    width: 34,
    height: 30,
    marginLeft: -17,
    marginTop: -15,
    zIndex: 2,
    opacity: 0.9,
    shadowColor: '#000',
    shadowOpacity: 0.55,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 5,
  },
  zoneLabel: { color: 'rgba(255,255,255,0.76)', fontSize: 8, lineHeight: 10, fontWeight: '900' },
  zonePressed: { backgroundColor: 'rgba(247,221,66,0.24)' },
  teams: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  team: { flex: 1, minWidth: 0, gap: Spacing.two, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.one },
  teamSwatch: { width: 16, height: 16, borderWidth: 1, borderRadius: 4 },
  positionSection: { minHeight: 64, gap: Spacing.one, borderWidth: 1, borderColor: 'transparent', borderRadius: Radius.md, padding: Spacing.one, overflow: 'visible' },
  sectionInsertionIndicator: { height: 4, marginVertical: 1, borderRadius: Radius.pill, backgroundColor: '#f7dd42' },
  placingBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.two, paddingVertical: Spacing.one },
  placingText: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.8 },
});
