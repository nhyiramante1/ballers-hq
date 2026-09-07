import type { Position, Team } from '@campus-ball/shared';
import { balanceNote, lineupBalance } from '@campus-ball/shared/lineup';
import type { LineupAssignment, MatchPlayer, TeamColour, TeamColours } from '@campus-ball/shared/contract';
import { countsAsConfirmed } from '@campus-ball/shared/match-rules';
import { router, useLocalSearchParams } from 'expo-router';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';

import { DragPreviewLayer } from '@/components/lineup/drag-preview-layer';
import { FormationPitch, compactLineupName } from '@/components/lineup/formation-pitch';
import { TEAM_COLOUR_OPTIONS, TEAM_COLOUR_STYLE } from '@/components/lineup/team-colours';
import { useLineupDragGesture } from '@/components/lineup/use-lineup-drag-gesture';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { BackButton } from '@/components/ui/back-button';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useMatch } from '@/hooks/use-match';
import { lineupEditorLabel } from '@/lib/lineup-label';
import { useTheme } from '@/hooks/use-theme';
import { loadFailureMessage } from '@/view-models/load-failure';
import {
  dragGhostPoint,
  lineupDropPlacement,
  lineupInsertionAnchorPlayerId,
  lineupInsertionMarkerX,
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

function initialAssignments(players: MatchPlayer[]): LineupAssignment[] {
  const eligible = players.filter(countsAsConfirmed);
  const existing = eligible.flatMap((player) => player.team && player.lineupSlot
    ? [{ playerId: player.id, team: player.team, slot: player.lineupSlot }]
    : []);
  return existing.length === eligible.length ? normalizeLineupAssignments(existing) : [];
}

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
}) {
  const theme = useTheme();
  const dragGesture = useLineupDragGesture({ onDrop, onDragStart, onDragMove, onDragEnd });
  const teamColors = teamCardColors(colour);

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
  const { match, viewerId, loading, pending, error, saveLineup } = useMatch(matchId);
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

  useEffect(() => {
    if (match && assignments === null) setAssignments(initialAssignments(match.players));
    if (match && teamColours === null) setTeamColours(match.lineup.teamColours);
  }, [assignments, match, teamColours]);

  const eligible = useMemo(() => match?.players.filter(countsAsConfirmed) ?? [], [match]);
  const assignedIds = useMemo(() => new Set(assignments?.map((assignment) => assignment.playerId) ?? []), [assignments]);
  const unassigned = eligible.filter((player) => !assignedIds.has(player.id));
  const complete = eligible.length > 0 && unassigned.length === 0;
  const preview = useMemo(
    () => match && assignments ? previewPlayers(match.players, assignments) : [],
    [assignments, match],
  );
  const teamCounts = teams.map((team) => assignments?.filter((assignment) => assignment.team === team).length ?? 0);
  const balanced = Math.abs((teamCounts[0] ?? 0) - (teamCounts[1] ?? 0)) <= 1;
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
   * What can truthfully be said about this split — CV-173.
   *
   * **Named in the copy rather than left to the reader.** CV-168 said *"uneven sides"* and made the
   * reader map that onto the two cards themselves. Saying **which** team is short is what connects
   * the sentence to the number that prompted the question.
   *
   * **Derived from the averages on screen, not from the solver's intent.** This is the editor, and
   * CV-73 keeps manual placements; a short side can end up weaker per head, and the reassuring
   * sentence would then be false. `balanceNote` decides which of the two things is true.
   */
  const note = strength === null ? { kind: 'none' as const } : balanceNote(strength);
  const saveReady = complete && balanced;

  function placePlayer(playerId: string, target: Target, insertionIndex?: number) {
    if (!assignments) return;
    setAssignments(placeLineupPlayer(assignments, playerId, target, insertionIndex));
    setSelectedPlayerId(null);
    setBuilderNotice(null);
  }

  function dropPlayer(playerId: string, pageX: number, pageY: number) {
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
    if (!match || !assignments || !teamColours || !saveReady) return;
    const saved = await saveLineup({ expectedRevision: match.lineup.revision, assignments, teamColours });
    if (saved) router.back();
  }

  if (loading) return <Screen><ThemedText>Loading lineup…</ThemedText></Screen>;
  if (!match || !assignments || !teamColours) return <Screen><BackButton /><ThemedText type="section">Lineup unavailable</ThemedText></Screen>;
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
  const pitchIndicatorZone = hoveredPlacement?.surface === 'pitch'
    ? pitchZoneLayout.find(({ target }) => lineupTargetKey(target) === hoveredTargetKey) ?? null
    : null;
  const pitchIndicatorX = assignments && draggingPlayerId && hoveredPlacement?.surface === 'pitch'
    ? lineupInsertionMarkerX(
      assignments,
      draggingPlayerId,
      hoveredPlacement.target,
      hoveredPlacement.insertionIndex,
    )
    : null;

  return (
    <GestureHandlerRootView style={styles.gestureRoot}>
      <Screen scrollEnabled={draggingPlayerId === null}>
      <View style={styles.header}>
        <BackButton />
        <ThemedText type="caption" themeColor="primary">
          {lineupEditorLabel(match.lineup)}
        </ThemedText>
      </View>
      <ThemedText type="title">Build the teams</ThemedText>
      {match.lockedAt === null && (
        <ThemedText type="small" themeColor="warning">
          Provisional lineup · it can change as confirmations change before lock.
        </ThemedText>
      )}
      <ThemedText themeColor="textSecondary">
        {complete
          ? 'Press and hold a player, then drag left or right within a pitch zone or team section to set their order. Tapping a section appends.'
          : `Assign every player to Green or White and a pitch section. Press and hold a card to drag it. ${unassigned.length} left.`}
      </ThemedText>

      <View style={[styles.colourEditor, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
        <ThemedText type="caption" themeColor="textSecondary">TEAM COLOURS</ThemedText>
        {teams.map((team) => {
          const selected = teamColours[team];
          const other = teamColours[team === 'a' ? 'b' : 'a'];
          return (
            <View key={team} style={styles.colourRow}>
              <View style={styles.colourLabel}>
                <View style={[styles.teamSwatch, { backgroundColor: TEAM_COLOUR_STYLE[selected].jersey, borderColor: TEAM_COLOUR_STYLE[selected].border }]} />
                <ThemedText type="smallBold">Team {team === 'a' ? '1' : '2'} · {TEAM_COLOUR_STYLE[selected].label}</ThemedText>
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
        players={preview}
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
            {pitchZoneLayout.map(({ target, top, height }) => {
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
                    {
                      top,
                      height,
                      borderColor: active ? '#f7dd42' : placing ? 'rgba(255,255,255,0.42)' : 'transparent',
                      backgroundColor: active ? 'rgba(247,221,66,0.13)' : 'transparent',
                    },
                    pressed && styles.zonePressed,
                  ]}>
                  {placing && <ThemedText style={styles.zoneLabel}>{positionLabel[target.position]}</ThemedText>}
                </Pressable>
              );
            })}
            {pitchIndicatorZone && pitchIndicatorX !== null && (
              <View
                pointerEvents="none"
                style={[
                  styles.pitchInsertionIndicator,
                  {
                    left: `${pitchIndicatorX}%`,
                    top: pitchIndicatorZone.top,
                    height: pitchIndicatorZone.height,
                  },
                ]}
              />
            )}
          </View>
        )}
      />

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
      {complete && balanced && note.kind === 'compensated' && (
        <ThemedText type="small" themeColor="textSecondary">
          {`${TEAM_COLOUR_STYLE[teamColours[note.shortTeam]].label} is a player short, so it gets the stronger players. The higher average there is the balance working, not a better team.`}
        </ThemedText>
      )}
      {/*
        **The other half of the truth, and the reason this item was held.** A short side can also be
        the weaker one — the editor keeps manual placements, so the arrangement on screen is not
        necessarily the one the solver would produce. Stated as the two facts and nothing more: no
        verdict, no threshold, and no claim about which arrangement is fair, for the same reason
        `lineupBalance` returns numbers rather than a boolean.
      */}
      {complete && balanced && note.kind === 'uncompensated' && (
        <ThemedText type="small" themeColor="textSecondary">
          {`${TEAM_COLOUR_STYLE[teamColours[note.shortTeam]].label} is a player short and has the lower average.`}
        </ThemedText>
      )}

      {!complete ? (
        <>
          <View style={styles.sectionHeading}>
            <ThemedText type="section">Unassigned players</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">Drag onto the pitch</ThemedText>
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
        </>
      ) : (
        <View style={styles.teams}>
          {teams.map((team) => (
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
              <View style={styles.teamHeading}>
                <View style={[styles.teamSwatch, { backgroundColor: TEAM_COLOUR_STYLE[teamColours[team]].jersey, borderColor: TEAM_COLOUR_STYLE[teamColours[team]].border }]} />
                {/*
                  **Theme text, not team text.** `TEAM_COLOUR_STYLE.text` is the colour to write *on*
                  a filled card — for the white team it is `#102019`, near-black, which was legible
                  only because the panel was filled light. With the panel unfilled that would be
                  near-black on the dark app background. The swatch beside it already carries the
                  team's identity, so the label does not need to.
                */}
                <ThemedText type="label">
                  {TEAM_COLOUR_STYLE[teamColours[team]].label} team · {teamCounts[team === 'a' ? 0 : 1]}
                  {strength && (strength[team].average !== null)
                    ? ` · avg ${Math.round(strength[team].average ?? 0)}`
                    : ''}
                </ThemedText>
              </View>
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
                      <ThemedText type="caption" themeColor="primary">{positionLabel[position]} · {rows.length}</ThemedText>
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
                            fullWidth
                            selected={selectedPlayerId === player.id}
                            dragging={draggingPlayerId === player.id}
                            colour={teamColours[team]}
                            onPress={() => setSelectedPlayerId((selected) => selected === player.id ? null : player.id)}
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
      )}

      {builderNotice && <ThemedText type="small" themeColor="warning">{builderNotice}</ThemedText>}
      {complete && !balanced && <ThemedText type="small" themeColor="warning">Move players until the teams differ by no more than one.</ThemedText>}
      {/*
        **CV-173 moved this line up beside the averages; it is deliberately not duplicated here.**

        It also dropped *"closest split available leaves N rating points between the teams"*. That
        sentence quantified a gap nobody asked about, and a number presented as a shortfall reads
        as the size of a defect — which is the reading the owner kept arriving at. The reason the
        gap exists is the useful part; the figure is not.
      */}
      {error !== null && <ThemedText themeColor="warning">{loadFailureMessage(error, 'Could not save the lineup.')}</ThemedText>}
      <DragPreviewLayer visible={dragGhost !== null}>{dragPreview}</DragPreviewLayer>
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
  pitchZone: { position: 'absolute', left: 10, right: 10, alignItems: 'flex-start', justifyContent: 'center', borderWidth: 1, borderRadius: Radius.sm, paddingLeft: Spacing.one },
  pitchInsertionIndicator: { position: 'absolute', width: 4, marginLeft: -2, zIndex: 2, borderRadius: Radius.pill, backgroundColor: '#f7dd42', shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 4 },
  zoneLabel: { color: 'rgba(255,255,255,0.76)', fontSize: 8, lineHeight: 10, fontWeight: '900' },
  zonePressed: { backgroundColor: 'rgba(247,221,66,0.24)' },
  teams: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  team: { flex: 1, minWidth: 0, gap: Spacing.two, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.one },
  teamHeading: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  teamSwatch: { width: 16, height: 16, borderWidth: 1, borderRadius: 4 },
  positionSection: { minHeight: 64, gap: Spacing.one, borderWidth: 1, borderColor: 'transparent', borderRadius: Radius.md, padding: Spacing.one, overflow: 'visible' },
  sectionInsertionIndicator: { height: 4, marginVertical: 1, borderRadius: Radius.pill, backgroundColor: '#f7dd42' },
  placingBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.two, paddingVertical: Spacing.one },
  placingText: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.8 },
});
