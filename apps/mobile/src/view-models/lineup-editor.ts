import type { Position, Team } from '@campus-ball/shared';
import type { LineupAssignment, MatchPlayer } from '@campus-ball/shared/contract';
import { lineupMarkerX, lineupMarkerY } from '@campus-ball/shared/lineup';
import { countsAsConfirmed } from '@campus-ball/shared/match-rules';

export type LineupTarget = { team: Team; position: Position };
export type ViewportRect = { x: number; y: number; width: number; height: number };
export type LineupTargetRects = Record<string, ViewportRect>;

export function lineupTargetKey(target: LineupTarget): string {
  return `${target.team}:${target.position}`;
}

export function lineupTargetFromKey(key: string | null): LineupTarget | null {
  if (!key) return null;
  const parts = key.split(':');
  const [team, position] = parts.length === 2
    ? parts
    : parts.length === 3 && (parts[0] === 'pitch' || parts[0] === 'section')
      ? parts.slice(1)
      : [];
  if ((team !== 'a' && team !== 'b') || !isPosition(position)) return null;
  return { team, position };
}

/**
 * Target measurement and pointer movement both use viewport coordinates. Keeping this one
 * hit test authoritative prevents the hover marker and the eventual drop from disagreeing.
 */
export function lineupTargetKeyAt(rects: LineupTargetRects, x: number, y: number, snapDistance = 0): string | null {
  for (const [key, rect] of Object.entries(rects)) {
    if (x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height) return key;
  }
  let nearest: string | null = null;
  let distance = snapDistance;
  for (const [key, rect] of Object.entries(rects)) {
    const dx = Math.max(rect.x - x, 0, x - rect.x - rect.width);
    const dy = Math.max(rect.y - y, 0, y - rect.y - rect.height);
    const gap = Math.hypot(dx, dy);
    if (gap <= distance) { distance = gap; nearest = key; }
  }
  return nearest;
}

export function dragGhostPoint(
  screenX: number,
  screenY: number,
  width: number,
  topOffset: number,
): { x: number; y: number } {
  return { x: screenX - width / 2, y: screenY + topOffset };
}

/**
 * Resolves a horizontal drop to the nearest slot in the row that will exist after insertion.
 * Target rectangles and gesture coordinates both use the viewport, while `lineupMarkerX` keeps
 * the insertion choices aligned with the positions the pitch will actually render.
 */
export function lineupInsertionIndex(
  rect: ViewportRect,
  dropX: number,
  currentRowSize: number,
  position: Position,
): number {
  const safeRowSize = Math.max(0, Math.floor(currentRowSize));
  if (safeRowSize === 0) return 0;
  if (rect.width <= 0) return safeRowSize;

  const xPercent = Math.max(0, Math.min(100, ((dropX - rect.x) / rect.width) * 100));
  const nextRowSize = safeRowSize + 1;
  let nearestIndex = 0;
  let nearestDistance = Number.POSITIVE_INFINITY;
  for (let index = 0; index < nextRowSize; index += 1) {
    const distance = Math.abs(xPercent - lineupMarkerX(index, nextRowSize, position));
    if (distance < nearestDistance) {
      nearestIndex = index;
      nearestDistance = distance;
    }
  }
  return nearestIndex;
}

export function lineupDropPlacement(
  rects: LineupTargetRects,
  assignments: LineupAssignment[],
  playerId: string,
  x: number,
  y: number,
  snapDistance = 0,
): { target: LineupTarget; insertionIndex: number } | null {
  const targetKey = lineupTargetKeyAt(rects, x, y, snapDistance);
  const target = lineupTargetFromKey(targetKey);
  const targetRect = targetKey ? rects[targetKey] : undefined;
  if (!target || !targetRect) return null;

  const currentRowSize = assignments.filter((assignment) =>
    assignment.playerId !== playerId
    && assignment.team === target.team
    && assignment.slot.position === target.position).length;
  return {
    target,
    insertionIndex: lineupInsertionIndex(targetRect, x, currentRowSize, target.position),
  };
}

/** The exact pitch x-coordinate for the row that will exist after this insertion. */
export function lineupInsertionMarkerX(
  assignments: LineupAssignment[],
  playerId: string,
  target: LineupTarget,
  insertionIndex: number,
): number {
  const currentRowSize = assignments.filter((assignment) =>
    assignment.playerId !== playerId
    && assignment.team === target.team
    && assignment.slot.position === target.position).length;
  const safeIndex = Math.max(0, Math.min(currentRowSize, Math.floor(insertionIndex)));
  return lineupMarkerX(safeIndex, currentRowSize + 1, target.position);
}

/** The existing list row that an insertion divider belongs immediately before, or null at end. */
export function lineupInsertionAnchorPlayerId(
  assignments: LineupAssignment[],
  playerId: string,
  target: LineupTarget,
  insertionIndex: number,
): string | null {
  const remainingRow = assignments
    .filter((assignment) => assignment.playerId !== playerId
      && assignment.team === target.team
      && assignment.slot.position === target.position)
    .sort((left, right) => left.slot.ordinal - right.slot.ordinal || left.playerId.localeCompare(right.playerId));
  const safeIndex = Math.max(0, Math.min(remainingRow.length, Math.floor(insertionIndex)));
  return remainingRow[safeIndex]?.playerId ?? null;
}

export function normalizeLineupAssignments(assignments: LineupAssignment[]): LineupAssignment[] {
  const next = assignments.map((assignment) => ({ ...assignment, slot: { ...assignment.slot } }));
  for (const team of ['a', 'b'] as const) {
    for (const position of ['gk', 'def', 'mid', 'fwd'] as const) {
      next.filter((assignment) => assignment.team === team && assignment.slot.position === position)
        .sort((left, right) => left.slot.ordinal - right.slot.ordinal || left.playerId.localeCompare(right.playerId))
        .forEach((assignment, index) => { assignment.slot.ordinal = index + 1; });
    }
  }
  return next;
}

/** Removing a middle shirt must close its row's ordinals before the server validates Save. */
export function benchLineupPlayer(assignments: LineupAssignment[], playerId: string): LineupAssignment[] {
  return normalizeLineupAssignments(assignments.filter((assignment) => assignment.playerId !== playerId));
}

/** A substitution keeps the outgoing shirt's exact team and slot. */
export function substituteLineupPlayer(assignments: LineupAssignment[], incomingId: string, outgoingId: string): LineupAssignment[] {
  if (assignments.some((assignment) => assignment.playerId === incomingId)) return assignments;
  return assignments.map((assignment) => assignment.playerId === outgoingId
    ? { ...assignment, playerId: incomingId, slot: { ...assignment.slot } } : assignment);
}

/** A direct shirt-on-shirt drop swaps exact slots; a bench shirt substitutes instead. */
export function swapLineupPlayers(assignments: LineupAssignment[], incomingId: string, outgoingId: string): LineupAssignment[] {
  if (incomingId === outgoingId) return assignments;
  const incoming = assignments.find(player => player.playerId === incomingId);
  const outgoing = assignments.find(player => player.playerId === outgoingId);
  if (!outgoing) return assignments;
  if (!incoming) return substituteLineupPlayer(assignments, incomingId, outgoingId);
  return assignments.map(player => player.playerId === incomingId
    ? { ...player, team: outgoing.team, slot: { ...outgoing.slot } }
    : player.playerId === outgoingId ? { ...player, team: incoming.team, slot: { ...incoming.slot } } : player);
}

/** Moves both already-assigned and pool players without mutating the editor's current state. */
export function placeLineupPlayer(
  assignments: LineupAssignment[],
  playerId: string,
  target: LineupTarget,
  insertionIndex?: number,
): LineupAssignment[] {
  const existing = assignments.find((assignment) => assignment.playerId === playerId);
  const next = normalizeLineupAssignments(
    assignments.filter((assignment) => assignment.playerId !== playerId),
  );
  const targetRow = next
    .filter((assignment) => assignment.team === target.team && assignment.slot.position === target.position)
    .sort((left, right) => left.slot.ordinal - right.slot.ordinal || left.playerId.localeCompare(right.playerId));
  const insertAt = insertionIndex === undefined
    ? targetRow.length
    : Math.max(0, Math.min(targetRow.length, Math.floor(insertionIndex)));
  const placed: LineupAssignment = existing
    ? { ...existing, team: target.team, slot: { position: target.position, ordinal: insertAt + 1 } }
    : { playerId, team: target.team, slot: { position: target.position, ordinal: insertAt + 1 } };

  targetRow.splice(insertAt, 0, placed);
  targetRow.forEach((assignment, index) => { assignment.slot.ordinal = index + 1; });
  next.push(placed);

  /**
   * **A team has one goalkeeper — owner-reported, and standing since manual placement shipped.**
   *
   * *"for some reason I can drop two players in the goalkeeper position; that should not be the
   * case."* `lineupSlots` has always generated exactly one `gk` per team, so the balancer could
   * never produce two; **only a hand-placed drop could, because placement enforced no capacity at
   * all.** Every other line genuinely scales with the squad, so `gk` is the only cap here.
   *
   * **The player already in goal returns to the pool rather than the drop being refused.** A
   * refusal mid-drag says no and explains nothing, and the editor lists unassigned players right
   * below the pitch, so the displaced keeper is visible and one tap from being placed again.
   */
  if (target.position === 'gk') {
    const displaced = next.filter((assignment) =>
      assignment.team === target.team
      && assignment.slot.position === 'gk'
      && assignment.playerId !== playerId);
    if (displaced.length > 0) {
      const evicted = new Set(displaced.map((assignment) => assignment.playerId));
      return normalizeLineupAssignments(next.filter((assignment) => !evicted.has(assignment.playerId)));
    }
  }

  return normalizeLineupAssignments(next);
}

function isPosition(value: string | undefined): value is Position {
  return value === 'gk' || value === 'def' || value === 'mid' || value === 'fwd';
}

export type LineupDropSlot = {
  key: string;
  target: LineupTarget;
  /** Where on the pitch the dragged player would stand if dropped here. */
  xPercent: number;
  /** The marker line's own height, not the band's centre — a band is a taller hit area. */
  yPercent: number;
};

/**
 * **One shirt, where this player would actually land — CV-184, second pass.**
 *
 * The first pass drew a shirt in every band at once, each showing the end of its line. **The owner
 * rejected it:** *"the shadow thing should only show up when I hover over a possible destination
 * not highlight all possible destinations when I pick up a player"*, and the per-band shirts also
 * advertised a default — *"the screen shows me I can put the player to the already on the row
 * players right as a default but not when I hover over there"* — a position nobody had asked for.
 *
 * So there is no default. Nothing is drawn until the finger is over a band, and then exactly one
 * shirt is drawn, at the live insertion point.
 *
 * **This changes what is drawn, not where anyone lands.** `placeLineupPlayer` is untouched, and the
 * returned point is the same one `lineupInsertionMarkerX` resolves for that insertion, so the shirt
 * cannot promise a place the drop will not honour.
 */
export function lineupDropSlot(
  assignments: LineupAssignment[],
  playerId: string | null,
  hovered: { target: LineupTarget; insertionIndex: number } | null,
): LineupDropSlot | null {
  if (playerId === null || hovered === null) return null;
  const { target } = hovered;
  /**
   * **The preview is the placement — Codex Third's second P1.**
   *
   * This used to recompute the landing point from the current row, and that recomputation did not
   * know about the one-goalkeeper rule. With a keeper already in goal the preview drew a two-player
   * goalkeeper row and promised **64%**; the drop then evicted the sitting keeper and stood the
   * replacement alone at **50%**. Two rules, one of them a copy, disagreeing exactly where the copy
   * had not been told about the other.
   *
   * So it no longer recomputes anything. It **runs the real placement** and reads back where the
   * player actually ended up. A capacity rule added to `placeLineupPlayer` tomorrow is honoured by
   * this drawing on the same day, because there is no second opinion left to forget to update.
   */
  const placed = placeLineupPlayer(assignments, playerId, target, hovered.insertionIndex);
  const row = placed
    .filter((assignment) =>
      assignment.team === target.team && assignment.slot.position === target.position)
    .sort((left, right) => left.slot.ordinal - right.slot.ordinal);
  const index = Math.max(0, row.findIndex((assignment) => assignment.playerId === playerId));
  return {
    key: lineupTargetKey(target),
    target,
    xPercent: lineupMarkerX(index, row.length, target.position),
    yPercent: lineupMarkerY(target.team, target.position),
  };
}

/**
 * **The editor's whole drop-shirt decision, in one testable place — CV-184, Codex Third's P1.**
 *
 * The screen used to choose the player itself, as `selectedPlayerId ?? draggingPlayerId`, and that
 * was the wrong way round. **Tap-select player A, then long-press player B without cancelling A:**
 * `beginDrag` sets the dragging id but does not clear the earlier selection, so the shirt was drawn
 * for A while hover and `placeLineupPlayer` both used B. When A sits in the hovered row and B does
 * not, the two disagree about the row's size, and the shirt lands at a different x from the player.
 *
 * **A drag outranks a selection**, because the hand holding a player is the more recent statement
 * of intent and is what the drop will honour.
 *
 * **The identity choice lives inside this function rather than at the call site**, which is the
 * point: the pure slot helper always received one already-correct id, so no test of it could ever
 * see this. Here the caller passes its state straight through and the precedence is under test.
 */
export function editorDropSlot(state: {
  assignments: LineupAssignment[] | null;
  draggingPlayerId: string | null;
  selectedPlayerId: string | null;
  hoveredPlacement: { surface: 'pitch' | 'section'; target: LineupTarget; insertionIndex: number } | null;
}): LineupDropSlot | null {
  const { hoveredPlacement } = state;
  if (hoveredPlacement === null || hoveredPlacement.surface !== 'pitch') return null;
  return lineupDropSlot(
    state.assignments ?? [],
    state.draggingPlayerId ?? state.selectedPlayerId,
    { target: hoveredPlacement.target, insertionIndex: hoveredPlacement.insertionIndex },
  );
}

export type LineupEditorState = {
  /** The teams whose bands are mounted and whose players may be moved. */
  editable: readonly ('a' | 'b')[];
  /** Drawn on the pitch and offered for interaction. */
  shownPlayers: LineupAssignment['playerId'][];
  /** Every assignment that must still reach the server, opponent placements included. */
  submittedPlayers: LineupAssignment['playerId'][];
  /** Whether Save may be pressed. */
  saveReady: boolean;
  /** Where the hover shirt is drawn, in the same coordinates the final marker uses. */
  dropPoint: { xPercent: number; yPercent: number; scale: number } | null;
};

/**
 * **What the lineup editor decides, in one place a test can reach — Codex Third's P1, twice.**
 *
 * The rules were right and the screen stopped consuming them, and nothing caught it: three reviewer
 * mutations against corrected code stayed green because the tests called `editableTeams` and then
 * **restated the screen's rule inside the test** rather than exercising it. Testing a rule in
 * isolation cannot detect whether the screen still asks.
 *
 * So the screen now asks this, and this is what the tests exercise. The three mutations it must
 * catch, named because they are the ones that got through:
 *
 * 1. the hover shirt drawn from flat coordinates while the markers are projected;
 * 2. the full roster sent to the pitch, making opponent markers visible and draggable again;
 * 3. `saveReady` gated on balance for a fixed side, which disables a valid uneven squad lineup.
 */
export function lineupEditorState(input: {
  editable: readonly ('a' | 'b')[];
  assignments: LineupAssignment[] | null;
  /** Whether every confirmed player holds a slot. A bench means this may be false and still save. */
  complete: boolean;
  balanced: boolean;
  angled: boolean;
  hovered: { target: LineupTarget; insertionIndex: number; surface: 'pitch' | 'section' } | null;
  playerInHand: string | null;
  project: (point: { xPercent: number; yPercent: number }, team: 'a' | 'b', angled: boolean)
  => { xPercent: number; yPercent: number; scale: number };
}): LineupEditorState {
  const assignments = input.assignments ?? [];
  const shown = assignments.filter((assignment) => input.editable.includes(assignment.team));
  const slot = lineupEditorDropSlot(input);
  return {
    editable: input.editable,
    shownPlayers: shown.map((assignment) => assignment.playerId),
    submittedPlayers: assignments.map((assignment) => assignment.playerId),
    /**
     * **A lineup may leave players on the bench — owner, 2026-09-22.** Save used to require every
     * confirmed player to hold a slot, which is exactly the rule that made nine players in a
     * seven-a-side unsaveable. What Save still requires is a team: at least one player placed on
     * the editable side, because an empty pitch is not a lineup anybody meant to file.
     *
     * Balance remains an ordinary-match rule — a squad brings who it brings — and it compares the
     * players who are *on*, not the bench.
     */
    saveReady: shown.length > 0 && (input.editable.length > 1 ? input.balanced : true),
    dropPoint: slot === null
      ? null
      : input.project(slot, slot.target.team, input.angled),
  };
}

function lineupEditorDropSlot(input: {
  assignments: LineupAssignment[] | null;
  playerInHand: string | null;
  hovered: { target: LineupTarget; insertionIndex: number; surface: 'pitch' | 'section' } | null;
}) {
  return editorDropSlot({
    assignments: input.assignments,
    draggingPlayerId: input.playerInHand,
    selectedPlayerId: null,
    hoveredPlacement: input.hovered,
  });
}

/**
 * **Owner, 2026-09-15: auto-balance "did nothing", and Edit showed everyone unassigned.** In a squad
 * match this compared the *editable side's* placements against *both squads'* confirmed players, so a
 * complete generated lineup for Riverside (4 placed) never equalled 8 confirmed and was discarded.
 * It now reads only the side this editor owns, and a squad row without a team letter takes its side's.
 *
 * **It no longer throws the lineup away when somebody is unplaced — owner, 2026-09-22: "when I click
 * edit it defaults to empty".** The old rule was *keep these placements only if every confirmed
 * player has one*, which was safe when a partial lineup meant a half-finished job. A bench is a
 * partial lineup on purpose, so nine confirmed with seven placed emptied the pitch and asked the
 * manager to build it again. Placements are kept as they are; whoever has no slot is on the bench.
 */
export function initialAssignments(
  players: MatchPlayer[],
  editable: readonly ('a' | 'b')[] = ['a', 'b'],
  sideTeam: (player: MatchPlayer) => 'a' | 'b' | null = (player) => player.team,
): LineupAssignment[] {
  const eligible = players.filter(countsAsConfirmed);
  const existing = eligible.flatMap((player) => {
    const team = player.team ?? sideTeam(player);
    return team && player.lineupSlot && editable.includes(team)
      ? [{ playerId: player.id, team, slot: player.lineupSlot }]
      : [];
  });
  return normalizeLineupAssignments(existing);
}

