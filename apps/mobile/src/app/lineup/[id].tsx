import type { Position, Team } from '@campus-ball/shared';
import type { LineupAssignment, MatchPlayer, TeamColour, TeamColours } from '@campus-ball/shared/contract';
import { countsAsConfirmed } from '@campus-ball/shared/match-rules';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Platform, Pressable, StyleSheet, View } from 'react-native';

import { DragPreviewLayer } from '@/components/lineup/drag-preview-layer';
import { FormationPitch, compactLineupName } from '@/components/lineup/formation-pitch';
import { TEAM_COLOUR_OPTIONS, TEAM_COLOUR_STYLE } from '@/components/lineup/team-colours';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useMatch } from '@/hooks/use-match';
import { useTheme } from '@/hooks/use-theme';
import { loadFailureMessage } from '@/view-models/load-failure';

const positions: Position[] = ['gk', 'def', 'mid', 'fwd'];
const teams: Team[] = ['a', 'b'];
const positionLabel: Record<Position, string> = { gk: 'GK', def: 'DEF', mid: 'MID', fwd: 'ATT' };
const DRAG_GHOST_WIDTH = 164;
const DRAG_GHOST_TOP_OFFSET = 12;

type Target = { team: Team; position: Position };
type Rect = { x: number; y: number; width: number; height: number };
type TargetRefs = Record<string, View | null>;
type TargetRects = Record<string, Rect>;

function screenPoint(nativeEvent: unknown, fallbackX: number, fallbackY: number): { x: number; y: number } {
  if (Platform.OS === 'web') {
    const pointer = nativeEvent as { clientX?: number; clientY?: number; pageX?: number; pageY?: number };
    if (Number.isFinite(pointer.clientX) && Number.isFinite(pointer.clientY)) {
      return { x: pointer.clientX as number, y: pointer.clientY as number };
    }
    // React Native Web omits client coordinates from its responder event, but
    // preserves the browser's raw page coordinates. The document itself does
    // not scroll (the Screen's internal container does), so these are the
    // viewport coordinates the fixed drag preview and measureInWindow expect.
    if (Number.isFinite(pointer.pageX) && Number.isFinite(pointer.pageY)) {
      return { x: pointer.pageX as number, y: pointer.pageY as number };
    }
  }
  return { x: fallbackX, y: fallbackY };
}

function dragGhostPoint(screenX: number, screenY: number): { x: number; y: number } {
  return {
    x: screenX - DRAG_GHOST_WIDTH / 2,
    y: screenY + DRAG_GHOST_TOP_OFFSET,
  };
}

function targetKey(target: Target): string {
  return `${target.team}:${target.position}`;
}

function initialAssignments(players: MatchPlayer[]): LineupAssignment[] {
  const eligible = players.filter(countsAsConfirmed);
  const existing = eligible.flatMap((player) => player.team && player.lineupSlot
    ? [{ playerId: player.id, team: player.team, slot: player.lineupSlot }]
    : []);
  return existing.length === eligible.length ? normalizeAssignments(existing) : [];
}

function normalizeAssignments(assignments: LineupAssignment[]): LineupAssignment[] {
  const next = assignments.map((assignment) => ({ ...assignment, slot: { ...assignment.slot } }));
  for (const team of teams) {
    for (const position of positions) {
      next.filter((assignment) => assignment.team === team && assignment.slot.position === position)
        .sort((left, right) => left.slot.ordinal - right.slot.ordinal || left.playerId.localeCompare(right.playerId))
        .forEach((assignment, index) => { assignment.slot.ordinal = index + 1; });
    }
  }
  return next;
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

async function targetAt(refs: TargetRefs, pageX: number, pageY: number): Promise<Target | null> {
  for (const team of teams) {
    for (const position of positions) {
      const target = { team, position };
      const rect = await measure(refs[targetKey(target)] ?? null);
      if (rect && pageX >= rect.x && pageX <= rect.x + rect.width && pageY >= rect.y && pageY <= rect.y + rect.height) {
        return target;
      }
    }
  }
  return null;
}

async function measureTargets(refs: TargetRefs): Promise<TargetRects> {
  const entries = await Promise.all(teams.flatMap((team) => positions.map(async (position) => {
    const target = { team, position };
    const key = targetKey(target);
    return [key, await measure(refs[key] ?? null)] as const;
  })));
  return Object.fromEntries(entries.filter((entry): entry is readonly [string, Rect] => entry[1] !== null));
}

function targetKeyAt(rects: TargetRects, pageX: number, pageY: number): string | null {
  for (const [key, rect] of Object.entries(rects)) {
    if (pageX >= rect.x && pageX <= rect.x + rect.width && pageY >= rect.y && pageY <= rect.y + rect.height) return key;
  }
  return null;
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
  const panResponder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) > 7 || Math.abs(gesture.dy) > 7,
    onMoveShouldSetPanResponderCapture: (_, gesture) => Math.abs(gesture.dx) > 7 || Math.abs(gesture.dy) > 7,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (event, gesture) => {
      const point = screenPoint(event.nativeEvent, gesture.x0, gesture.y0);
      onDragStart(point.x, point.y);
    },
    onPanResponderMove: (event, gesture) => {
      if (Platform.OS === 'web') return;
      const point = screenPoint(event.nativeEvent, gesture.moveX, gesture.moveY);
      onDragMove(point.x, point.y);
    },
    onPanResponderRelease: (event, gesture) => {
      const point = screenPoint(event.nativeEvent, gesture.moveX, gesture.moveY);
      onDrop(point.x, point.y);
      onDragEnd();
    },
    onPanResponderTerminate: onDragEnd,
  }), [onDragEnd, onDragMove, onDragStart, onDrop]);
  const teamColors = teamCardColors(colour);

  return (
    <View
      style={[styles.dragCard, fullWidth && styles.sectionDragCard, dragging && styles.dragSource]}
      {...panResponder.panHandlers}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${compactLineupName(player.displayName)}, ${subtitle}`}
        accessibilityHint="Drag to a lineup section, or tap and then tap a section."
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
  const [hoveredTargetKey, setHoveredTargetKey] = useState<string | null>(null);
  const [builderNotice, setBuilderNotice] = useState<string | null>(null);
  const [dragGhost, setDragGhost] = useState<{ player: MatchPlayer; subtitle: string; colour?: TeamColour } | null>(null);
  const [teamColours, setTeamColours] = useState<TeamColours | null>(null);
  const pitchTargets = useRef<TargetRefs>({});
  const sectionTargets = useRef<TargetRefs>({});
  const dragTargetRects = useRef<TargetRects>({});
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
  const saveReady = complete && balanced;

  function placePlayer(playerId: string, target: Target) {
    if (!assignments) return;
    const source = assignments.find((assignment) => assignment.playerId === playerId);

    let next = assignments.map((assignment) => ({ ...assignment, slot: { ...assignment.slot } }));
    if (!source) {
      next.push({ playerId, team: target.team, slot: { position: target.position, ordinal: next.length + 1 } });
    } else {
      const moving = next.find((assignment) => assignment.playerId === playerId);
      if (!moving) return;
      moving.team = target.team;
      moving.slot = { position: target.position, ordinal: next.length + 1 };
    }
    next = normalizeAssignments(next);
    setAssignments(next);
    setSelectedPlayerId(null);
    setBuilderNotice(null);
  }

  async function dropPlayer(playerId: string, refs: TargetRefs, pageX: number, pageY: number) {
    const point = Platform.OS === 'web' && webDragPoint.current
      ? webDragPoint.current
      : { x: pageX, y: pageY };
    const target = await targetAt(refs, point.x, point.y);
    if (!target) {
      setBuilderNotice('Drop the player inside a labelled lineup section.');
      return;
    }
    placePlayer(playerId, target);
  }

  async function beginDrag(
    player: MatchPlayer,
    subtitle: string,
    refs: TargetRefs,
    pageX: number,
    pageY: number,
    colour?: TeamColour,
  ) {
    dragPoint.setValue(dragGhostPoint(pageX, pageY));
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
    setDraggingPlayerId(playerId);
    setHoveredTargetKey(null);
    dragTargetRects.current = await measureTargets(refs);
  }

  function moveDrag(pageX: number, pageY: number) {
    webDragPoint.current = { x: pageX, y: pageY };
    dragPoint.setValue(dragGhostPoint(pageX, pageY));
    const nextTarget = targetKeyAt(dragTargetRects.current, pageX, pageY);
    setHoveredTargetKey((current) => current === nextTarget ? current : nextTarget);
  }

  function endDrag() {
    webDragCleanup.current?.();
    setDraggingPlayerId(null);
    setDragGhost(null);
    setHoveredTargetKey(null);
    dragTargetRects.current = {};
    webDragPoint.current = null;
  }

  function pressTarget(target: Target) {
    if (!selectedPlayerId) {
      setBuilderNotice('Select a player first, then choose a section.');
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
  if (!match || !assignments || !teamColours) return <Screen><ActionButton label="Back" tone="secondary" onPress={() => router.back()} /><ThemedText type="section">Lineup unavailable</ThemedText></Screen>;
  if (!(match.viewer.canEditLineup ?? match.viewer.isHost)) return <Screen><ActionButton label="Back" tone="secondary" onPress={() => router.back()} /><ThemedText type="section">Only the match host, squad owner, or squad manager can edit this lineup.</ThemedText></Screen>;
  if (match.lockedAt === null) return <Screen><ActionButton label="Back" tone="secondary" onPress={() => router.back()} /><ThemedText type="section">The match must lock first.</ThemedText></Screen>;

  const activeTargets = complete ? sectionTargets.current : pitchTargets.current;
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

  return (
    <Screen>
      <View style={styles.header}>
        <ActionButton label="Back" tone="secondary" onPress={() => router.back()} />
        <ThemedText type="caption" themeColor="primary">
          {match.lineup.generatedAt === null ? 'MANUAL LINEUP' : match.teamMode === 'auto' ? 'EDIT AUTO LINEUP' : 'EDIT MANUAL LINEUP'}
        </ThemedText>
      </View>
      <ThemedText type="title">Build the teams</ThemedText>
      <ThemedText themeColor="textSecondary">
        {complete
          ? 'Move players between the team sections below. Every move updates the formation.'
          : `Assign every player to Green or White and a pitch section. ${unassigned.length} left.`}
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

      <FormationPitch
        players={preview}
        viewerId={viewerId}
        generated
        editing
        teamColours={teamColours}
        overlay={!complete ? (
          <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
            {pitchZoneLayout.map(({ target, top, height }) => {
              const key = targetKey(target);
              const active = draggingPlayerId !== null && hoveredTargetKey === key;
              const count = assignments.filter((assignment) => assignment.team === target.team && assignment.slot.position === target.position).length;
              return (
                <Pressable
                  key={key}
                  ref={(view) => { pitchTargets.current[key] = view; }}
                  accessibilityRole="button"
                  accessibilityLabel={`Place selected player in ${TEAM_COLOUR_STYLE[teamColours[target.team]].label} ${positionLabel[target.position]}`}
                  onPress={() => pressTarget(target)}
                  style={({ pressed }) => [
                    styles.pitchZone,
                    { top, height, borderColor: active ? '#f7dd42' : 'rgba(255,255,255,0.3)', backgroundColor: active ? 'rgba(247,221,66,0.13)' : 'rgba(7,28,16,0.12)' },
                    pressed && styles.zonePressed,
                  ]}>
                  <ThemedText style={styles.zoneLabel}>{TEAM_COLOUR_STYLE[teamColours[target.team]].label.toUpperCase()} · {positionLabel[target.position]}{count > 0 ? ` · ${count}` : ''}</ThemedText>
                </Pressable>
              );
            })}
          </View>
        ) : undefined}
      />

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
                onDrop={(x, y) => { void dropPlayer(player.id, pitchTargets.current, x, y); }}
                onDragStart={(x, y) => { void beginDrag(player, `${player.jerseyNo == null ? '' : `#${player.jerseyNo} · `}${preferredPositionCopy(player)}`, pitchTargets.current, x, y); }}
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
                {
                  borderColor: TEAM_COLOUR_STYLE[teamColours[team]].border,
                  backgroundColor: TEAM_COLOUR_STYLE[teamColours[team]].card,
                },
              ]}>
              <View style={styles.teamHeading}>
                <View style={[styles.teamSwatch, { backgroundColor: TEAM_COLOUR_STYLE[teamColours[team]].jersey, borderColor: TEAM_COLOUR_STYLE[teamColours[team]].border }]} />
                <ThemedText type="label" style={{ color: TEAM_COLOUR_STYLE[teamColours[team]].text }}>{TEAM_COLOUR_STYLE[teamColours[team]].label} team · {teamCounts[team === 'a' ? 0 : 1]}</ThemedText>
              </View>
              {positions.map((position) => {
                const target = { team, position };
                const key = targetKey(target);
                const rows = assignments.filter((assignment) => assignment.team === team && assignment.slot.position === position);
                const active = draggingPlayerId !== null && hoveredTargetKey === key;
                return (
                  <View
                    key={key}
                    ref={(view) => { sectionTargets.current[key] = view; }}
                    style={[styles.positionSection, { borderColor: active ? theme.primary : theme.border, backgroundColor: active ? theme.backgroundSelected : theme.backgroundElement }]}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Move selected player to ${TEAM_COLOUR_STYLE[teamColours[team]].label} ${positionLabel[position]}`}
                      onPress={() => pressTarget(target)}>
                      <ThemedText type="caption" themeColor="primary">{positionLabel[position]} · {rows.length}</ThemedText>
                    </Pressable>
                    {rows.map((assignment) => {
                      const player = eligible.find((candidate) => candidate.id === assignment.playerId);
                      return player ? (
                        <DraggablePlayerCard
                          key={player.id}
                          player={player}
                          subtitle={preferredPositionCopy(player)}
                          fullWidth
                          selected={selectedPlayerId === player.id}
                          dragging={draggingPlayerId === player.id}
                          colour={teamColours[team]}
                          onPress={() => setSelectedPlayerId((selected) => selected === player.id ? null : player.id)}
                          onDrop={(x, y) => { void dropPlayer(player.id, activeTargets, x, y); }}
                          onDragStart={(x, y) => { void beginDrag(player, preferredPositionCopy(player), sectionTargets.current, x, y, teamColours[team]); }}
                          onDragMove={moveDrag}
                          onDragEnd={endDrag}
                        />
                      ) : null;
                    })}
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      )}

      {selectedPlayerId && <ThemedText type="small" themeColor="primary">Player selected. Tap any labelled section to place them.</ThemedText>}
      {builderNotice && <ThemedText type="small" themeColor="warning">{builderNotice}</ThemedText>}
      {complete && !balanced && <ThemedText type="small" themeColor="warning">Move players until the teams differ by no more than one.</ThemedText>}
      {error !== null && <ThemedText themeColor="warning">{loadFailureMessage(error, 'Could not save the lineup.')}</ThemedText>}
      <DragPreviewLayer visible={dragGhost !== null}>{dragPreview}</DragPreviewLayer>
      <ActionButton label={pending ? 'Saving…' : 'Save lineup'} disabled={pending || !saveReady} onPress={() => { void save(); }} />
    </Screen>
  );
}

const pitchZoneLayout: Array<{ target: Target; top: `${number}%`; height: `${number}%` }> = [
  { target: { team: 'b', position: 'gk' }, top: '2%', height: '11%' },
  { target: { team: 'b', position: 'def' }, top: '14%', height: '14%' },
  { target: { team: 'b', position: 'mid' }, top: '29%', height: '10%' },
  { target: { team: 'b', position: 'fwd' }, top: '40%', height: '9%' },
  { target: { team: 'a', position: 'fwd' }, top: '51%', height: '9%' },
  { target: { team: 'a', position: 'mid' }, top: '61%', height: '10%' },
  { target: { team: 'a', position: 'def' }, top: '72%', height: '14%' },
  { target: { team: 'a', position: 'gk' }, top: '87%', height: '11%' },
];

const styles = StyleSheet.create({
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
  zoneLabel: { color: 'rgba(255,255,255,0.76)', fontSize: 8, lineHeight: 10, fontWeight: '900' },
  zonePressed: { backgroundColor: 'rgba(247,221,66,0.24)' },
  teams: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  team: { flex: 1, minWidth: 0, gap: Spacing.two, borderWidth: 2, borderRadius: Radius.md, padding: Spacing.one },
  teamHeading: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  teamSwatch: { width: 16, height: 16, borderWidth: 1, borderRadius: 4 },
  positionSection: { minHeight: 64, gap: Spacing.one, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.one, overflow: 'visible' },
  pressed: { opacity: 0.8 },
});
