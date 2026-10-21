import type { Position, Team } from '@campus-ball/shared';
import { lineupBalance, unevenSidesNote } from '@campus-ball/shared/lineup';
import type { LineupAssignment, MatchPlayer, TeamColour, TeamColours } from '@campus-ball/shared/contract';
import { arrivalLabel, comingLater, lineupEligible } from '@campus-ball/shared/arrivals';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Platform, Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';

import { DragPreviewLayer } from '@/components/lineup/drag-preview-layer';
import { FormationPitch, GhostJersey, compactLineupName } from '@/components/lineup/formation-pitch';
import { PitchStyleToggle } from '@/components/lineup/one-side-pitch';
import { usePitchStyle } from '@/hooks/use-pitch-style';
import { TEAM_COLOUR_OPTIONS, TEAM_COLOUR_STYLE } from '@/components/lineup/team-colours';
import { TeamSummaryHeading } from '@/components/lineup/team-summary-heading';
import { useLineupDragGesture } from '@/components/lineup/use-lineup-drag-gesture';
import { lineupDropFeedback } from '@/lib/lineup-drop-feedback';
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
  benchLineupPlayer,
  substituteLineupPlayer,
  swapLineupPlayers,
  lineupDropPlacement,
  editorDropSlot,
  initialAssignments,
  lineupEditorState,
  lineupTargetKey,
  lineupTargetKeyAt,
  placeLineupPlayer,
  type LineupTarget as Target,
  type LineupTargetRects as TargetRects,
  type ViewportRect as Rect,
} from '@/view-models/lineup-editor';

const positions: Position[] = ['gk', 'def', 'mid', 'fwd'];
const teams: Team[] = ['a', 'b'];
const positionLabel: Record<Position, string> = { gk: 'GK', def: 'DEF', mid: 'MID', fwd: 'ATT' };
const DRAG_GHOST_WIDTH = 164;
// Keep the lifted card just above the finger rather than trailing below it.
const DRAG_GHOST_TOP_OFFSET = -100;
const DROP_SNAP_DISTANCE_PT = 12;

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
}) {
  const theme = useTheme();
  const { gesture: dragGesture, onPress: press } = useLineupDragGesture({ onDrop, onDragStart, onDragMove, onDragEnd, onPress });
  const teamColors = teamCardColors(colour);
  return (
    <GestureDetector gesture={dragGesture}>
      <View
        style={[
          styles.dragCard,
          dragging && styles.dragSource,
          Platform.OS === 'web' && ({ touchAction: 'none' } as never),
        ]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${compactLineupName(player.displayName)}, ${subtitle}`}
          accessibilityHint="Drag to place or substitute this player. Or tap, then tap a position. Scroll using space around the cards."
          accessibilityState={{ selected }}
          onPress={press}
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
  const [hoveredSubstituteId, setHoveredSubstituteId] = useState<string | null>(null);
  const [pitchStyle, setPitchStyle] = usePitchStyle();
  const [hoveredBench, setHoveredBench] = useState(false);
  const [lastDrop, setLastDrop] = useState<{ playerId: string; message: string } | null>(null);
  const dropTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pitchTargets = useRef<TargetRefs>({});
  const benchTarget = useRef<View | null>(null);
  const benchRect = useRef<Rect | null>(null);
  const playerTargets = useRef<TargetRefs>({});
  const playerRects = useRef<TargetRects>({});
  const dragTargetRects = useRef<TargetRects>({});
  const draggingPlayerIdRef = useRef<string | null>(null);
  const dragGeneration = useRef(0);
  const dragPoint = useRef(new Animated.ValueXY()).current;
  const webDragPoint = useRef<{ x: number; y: number } | null>(null);
  const webDragCleanup = useRef<(() => void) | null>(null);

  useEffect(() => () => webDragCleanup.current?.(), []);
  useEffect(() => () => { if (dropTimer.current) clearTimeout(dropTimer.current); }, []);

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
    () => (match ? editablePlayers(match, viewerId).filter(lineupEligible) : []),
    [match, viewerId],
  );
  /**
   * **One editable side means one pitch — owner review 4.** There is no opposing half to arrange,
   * so the squad takes the whole pitch and it is seen from behind the goal, the same drawing the
   * match screen gives a hidden opponent.
   */
  const oneSide = editable.length === 1;
  const angled = oneSide && pitchStyle === 'angled';
  const assignedIds = useMemo(() => new Set(assignments?.map((assignment) => assignment.playerId) ?? []), [assignments]);
  const benchSubtitle = (player: MatchPlayer) => {
    const arrival = comingLater(player) && player.arrangedArrivalAt
      ? `Coming later · ~${new Date(player.arrangedArrivalAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: match!.squad.timezone })}`
      : arrivalLabel(player, match?.kickoffAt);
    return [player.jerseyNo == null ? null : `#${player.jerseyNo}`, preferredPositionCopy(player), arrival].filter(Boolean).join(' · ');
  };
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
  const evenSides = Math.abs((teamCounts[0] ?? 0) - (teamCounts[1] ?? 0)) <= 1;
  // **Uneven sides — owner, 2026-10-19.** Balance is a planning rule. After kickoff the editor records
  // who actually played on each side, and the server accepts any split then, so Save must too.
  const balanced = evenSides || (!!match && Date.now() >= new Date(match.kickoffAt).getTime());

  const editorState = lineupEditorState({
    editable,
    assignments,
    complete,
    balanced,
    angled,
    hovered: hoveredPlacement,
    playerInHand: draggingPlayerId ?? selectedPlayerId,
    project: (point, team, isAngled) => projectedMarkerPoint(point, team, isAngled, oneSide),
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
    setAssignments(benchLineupPlayer(assignments, playerId));
    setSelectedPlayerId(null);
    setBuilderNotice(null);
  }

  /**
   * **A substitution is one move, not two.** Taking one player off and putting another on as
   * separate edits would leave a side a player short in between — and, once this screen is used
   * during a match, would publish that gap to everyone watching. The pair exchange in a single
   * state change, so the lineup goes from eleven to eleven.
   */
  function swapWithBenched(benchedPlayerId: string, placedPlayerId: string) {
    if (!assignments) return;
    setAssignments(substituteLineupPlayer(assignments, benchedPlayerId, placedPlayerId));
    setSelectedPlayerId(null);
    setBuilderNotice(null);
  }

  function placePlayer(playerId: string, target: Target, insertionIndex?: number) {
    if (!assignments) return false;
    const next = placeLineupPlayer(assignments, playerId, target, insertionIndex);
    const capacity = match?.maxPlayers == null ? null
      : match.awaySquad ? Math.floor(match.maxPlayers / 2) : match.maxPlayers;
    const placedCount = oneSide ? next.filter((assignment) => assignment.team === target.team).length : next.length;
    if (capacity !== null && placedCount > capacity) {
      setBuilderNotice('The pitch is full. Tap a substitute then a shirt to swap, or bench someone first.');
      return false;
    }
    setAssignments(next);
    setSelectedPlayerId(null);
    setBuilderNotice(null);
    return true;
  }

  function confirmDrop(playerId: string, message: string) {
    lineupDropFeedback();
    if (dropTimer.current) clearTimeout(dropTimer.current);
    setLastDrop({ playerId, message });
    dropTimer.current = setTimeout(() => setLastDrop(null), 1200);
  }

  function dropPlayer(playerId: string, pageX: number, pageY: number) {
    // AppState/stray-touch cancellation clears this ref synchronously. Gesture Handler may still
    // deliver the interrupted gesture's late `onEnd`; it must not turn a cancelled drag into a
    // placement after the app returns from the switcher.
    if (draggingPlayerIdRef.current !== playerId) return;
    const point = Platform.OS === 'web' && webDragPoint.current
      ? webDragPoint.current
      : { x: pageX, y: pageY };
    if (benchRect.current && lineupTargetKeyAt({ bench: benchRect.current }, point.x, point.y)) {
      if (!assignedIds.has(playerId)) return;
      benchPlayer(playerId);
      confirmDrop(playerId, 'Moved to the bench');
      return;
    }
    const replacedId = lineupTargetKeyAt(playerRects.current, point.x, point.y);
    if (replacedId && replacedId !== playerId && assignments) {
      const replaced = eligible.find(player => player.id === replacedId);
      const swapping = assignedIds.has(playerId);
      setAssignments(swapLineupPlayers(assignments, playerId, replacedId));
      setSelectedPlayerId(null);
      setBuilderNotice(null);
      confirmDrop(playerId, `${swapping ? 'Swapped with' : 'Substituted for'} ${compactLineupName(replaced?.displayName ?? 'player')}`);
      return;
    }
    const placement = assignments
      ? lineupDropPlacement(dragTargetRects.current, assignments, playerId, point.x, point.y, DROP_SNAP_DISTANCE_PT)
      : null;
    if (!placement) {
      setBuilderNotice('Drop inside a pitch zone or the Bench. You can also tap a player, then their destination.');
      return;
    }
    if (placePlayer(playerId, placement.target, placement.insertionIndex)) confirmDrop(playerId, 'Placed in the highlighted slot');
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
      const cancelTracking = () => endDrag();
      const stopTracking = () => {
        window.removeEventListener('pointermove', trackPointer, true);
        window.removeEventListener('pointerup', stopTracking, true);
        window.removeEventListener('pointercancel', cancelTracking, true);
        window.removeEventListener('blur', cancelTracking);
        if (webDragCleanup.current === stopTracking) webDragCleanup.current = null;
      };
      window.addEventListener('pointermove', trackPointer, true);
      window.addEventListener('pointerup', stopTracking, true);
      window.addEventListener('pointercancel', cancelTracking, true);
      window.addEventListener('blur', cancelTracking);
      webDragCleanup.current = stopTracking;
    }
    setDragGhost({ player, subtitle, colour });
    setSelectedPlayerId(null);
    setLastDrop(null);
    const playerId = player.id;
    draggingPlayerIdRef.current = playerId;
    setDraggingPlayerId(playerId);
    setHoveredPlacement(null);
    const [pitchRects, measuredBench, markers] = await Promise.all([
      measureTargets(pitchTargets.current, 'pitch'),
      measure(benchTarget.current),
      Promise.all(Object.entries(playerTargets.current).map(async ([id, view]) => [id, await measure(view)] as const)),
    ]);
    if (dragGeneration.current === generation) {
      dragTargetRects.current = pitchRects;
      benchRect.current = measuredBench;
      playerRects.current = Object.fromEntries(markers.filter((entry): entry is readonly [string, Rect] => entry[1] !== null));
      const latest = webDragPoint.current;
      if (latest) moveDrag(latest.x, latest.y);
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
    const overBench = !!benchRect.current && !!lineupTargetKeyAt({ bench: benchRect.current }, pageX, pageY);
    setHoveredBench(overBench);
    const surfaceKey = overBench ? null : lineupTargetKeyAt(dragTargetRects.current, pageX, pageY, DROP_SNAP_DISTANCE_PT);
    const playerId = draggingPlayerIdRef.current;
    const hoveredId = !overBench ? lineupTargetKeyAt(playerRects.current, pageX, pageY) : null;
    const swapId = hoveredId !== playerId ? hoveredId : null;
    setHoveredSubstituteId(swapId);
    const placement = assignments && playerId && swapId === null && !overBench
      ? lineupDropPlacement(dragTargetRects.current, assignments, playerId, pageX, pageY, DROP_SNAP_DISTANCE_PT)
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
    setHoveredSubstituteId(null);
    setHoveredBench(false);
    dragTargetRects.current = {};
    playerRects.current = {};
    benchRect.current = null;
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
          testID="lineup-drag-preview"
          accessibilityElementsHidden
          style={[
            styles.dragGhost,
            {
              borderColor: teamCardColors(dragGhost.colour)?.borderColor ?? theme.primary,
              backgroundColor: teamCardColors(dragGhost.colour)?.backgroundColor ?? theme.backgroundSelected,
              transform: [...dragPoint.getTranslateTransform(), { scale: 1.04 }],
            },
          ]}>
          <ThemedText numberOfLines={1} style={[styles.playerName, dragGhost.colour && { color: teamCardColors(dragGhost.colour)?.textColor }]}>{compactLineupName(dragGhost.player.displayName)}</ThemedText>
          <ThemedText type="caption" themeColor={dragGhost.colour ? undefined : 'textSecondary'} style={dragGhost.colour && { color: teamCardColors(dragGhost.colour)?.mutedColor }}>{dragGhost.subtitle}</ThemedText>
          <ThemedText type="caption" numberOfLines={1} testID="lineup-drop-hint" themeColor="primary">
            {hoveredBench ? 'DROP ON BENCH' : hoveredSubstituteId
              ? `${assignedIds.has(dragGhost.player.id) ? 'SWAP WITH' : 'SUB FOR'} ${compactLineupName(eligible.find(player => player.id === hoveredSubstituteId)?.displayName ?? 'player')}`
              : hoveredPlacement ? `DROP IN ${TEAM_COLOUR_STYLE[teamColours![hoveredPlacement.target.team]].label.toUpperCase()} ${positionLabel[hoveredPlacement.target.position]}`
                : 'MOVE TO A SLOT OR BENCH'}
          </ThemedText>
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
      {match.lineup.afterFullTimeEdit && <ThemedText type="small" themeColor="textSecondary">
        {`Edited after full time by ${match.lineup.afterFullTimeEdit.displayName}`}
      </ThemedText>}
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
          : `Drag a player to a slot, shirt or Bench, or tap then tap a destination. Scroll in the space around players. ${unassigned.length} on the bench; substitutes can stay there when you save.`}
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
                  {oneSide && (match.awaySquad || match.opponentName != null)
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

      {oneSide && <PitchStyleToggle value={pitchStyle} onChange={setPitchStyle} />}
      <FormationPitch
        angled={angled}
        oneSide={oneSide}
        players={shownPlayers}
        viewerId={viewerId}
        generated={match.lineup.generatedAt !== null}
        editing
        teamColours={teamColours}
        playerInteraction={(player) => ({
          markerRef: (view) => { playerTargets.current[player.id] = view; },
          selected: selectedPlayerId === player.id || hoveredSubstituteId === player.id || lastDrop?.playerId === player.id,
          dragging: draggingPlayerId === player.id,
          onPress: () => {
            if (selectedPlayerId !== null && !assignedIds.has(selectedPlayerId)) {
              swapWithBenched(selectedPlayerId, player.id);
            } else {
              setSelectedPlayerId((selected) => selected === player.id ? null : player.id);
            }
          },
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
              const band = oneSide
                ? angledBand({
                  topPercent: Number.parseFloat(top),
                  heightPercent: Number.parseFloat(height),
                }, target.team, angled)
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
              const shown = editorState.dropPoint ?? projectedMarkerPoint(dropSlot, dropSlot.target.team, angled, oneSide);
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
      <View ref={benchTarget} collapsable={false} testID="lineup-bench" style={[styles.benchDropZone, {
        borderColor: hoveredBench ? '#f7dd42' : draggingPlayerId ? theme.primary : theme.border,
        backgroundColor: hoveredBench ? theme.backgroundSelected : undefined,
      }]}>
      {/* Reserve the feedback row so clearing a confirmation at pickup cannot shift the bench. */}
      <View style={styles.dropConfirmation}>
        {lastDrop && <ThemedText testID="lineup-drop-confirmation" numberOfLines={1} type="smallBold" themeColor="primary" accessibilityLiveRegion="polite">{lastDrop.message}</ThemedText>}
      </View>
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
            subtitle={benchSubtitle(player)}
            selected={selectedPlayerId === player.id}
            dragging={draggingPlayerId === player.id}
            onPress={() => setSelectedPlayerId((selected) => selected === player.id ? null : player.id)}
            onDrop={(x, y) => dropPlayer(player.id, x, y)}
            onDragStart={(x, y) => { void beginDrag(player, benchSubtitle(player), x, y); }}
            onDragMove={moveDrag}
            onDragEnd={endDrag}
          />
        ))}
      </View>
      <ThemedText type="caption" themeColor="textSecondary">Drag here to bench a player, or select their shirt and tap Bench. Tap a substitute then a shirt to swap.</ThemedText>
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
      {complete && evenSides && unevenNote !== null && (
        <ThemedText type="small" themeColor="textSecondary">{unevenNote}</ThemedText>
      )}

      <View style={styles.teams}>
        {teams.filter((team) => editable.includes(team)).map((team) => (
          <View key={team} style={styles.team}>
            <TeamSummaryHeading
              label={editable.length === 1 && (match.awaySquad || match.opponentName != null)
                ? (viewedSquadId(match, viewerId) === match.squad.id ? match.squad.name : match.awaySquad?.name ?? match.squad.name)
                : TEAM_COLOUR_STYLE[teamColours[team]].label}
              isSquadName={editable.length === 1 && (match.awaySquad != null || match.opponentName != null)}
              playerCount={teamCounts[team === 'a' ? 0 : 1] ?? 0}
              average={strength?.[team].average ?? null}
              jerseyColour={TEAM_COLOUR_STYLE[teamColours[team]].jersey}
              borderColour={TEAM_COLOUR_STYLE[teamColours[team]].border}
            />
          </View>
        ))}
      </View>

      {/* Balance is an ordinary-match rule; one squad's side has nothing to balance against (owner, 2026-09-15). */}
      {!balanced && !oneSide && <ThemedText type="small" themeColor="warning">Move players until the teams differ by no more than one.</ThemedText>}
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
  benchDropZone: { borderWidth: 1, borderStyle: 'dashed', borderRadius: Radius.md, padding: Spacing.two, gap: Spacing.two, minHeight: 96 },
  playerPool: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, overflow: 'visible' },
  dragCard: { minWidth: 0, flexGrow: 1, flexBasis: '44%' },
  dragSource: { opacity: 0.18 },
  dropConfirmation: { height: 20, justifyContent: 'center' },
  dragOverlay: { position: 'absolute', inset: 0, zIndex: 1000 },
  dragGhost: { position: 'absolute', width: DRAG_GHOST_WIDTH, height: 80, justifyContent: 'center', gap: 2, borderWidth: 2, borderRadius: Radius.md, paddingHorizontal: Spacing.two, paddingVertical: Spacing.one, shadowColor: '#000', shadowOpacity: 0.36, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 24 },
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
