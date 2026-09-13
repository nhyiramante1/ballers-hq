import type { Position, Team } from '@campus-ball/shared';
import type { LineupAssignment } from '@campus-ball/shared/contract';
import { lineupMarkerX, lineupMarkerY } from '@campus-ball/shared/lineup';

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
export function lineupTargetKeyAt(rects: LineupTargetRects, x: number, y: number): string | null {
  for (const [key, rect] of Object.entries(rects)) {
    if (x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height) return key;
  }
  return null;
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
): { target: LineupTarget; insertionIndex: number } | null {
  const targetKey = lineupTargetKeyAt(rects, x, y);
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
  const rowSize = assignments.filter((assignment) =>
    assignment.playerId !== playerId
    && assignment.team === target.team
    && assignment.slot.position === target.position).length;
  const index = Math.max(0, Math.min(rowSize, Math.floor(hovered.insertionIndex)));
  return {
    key: lineupTargetKey(target),
    target,
    xPercent: lineupMarkerX(index, rowSize + 1, target.position),
    yPercent: lineupMarkerY(target.team, target.position),
  };
}
