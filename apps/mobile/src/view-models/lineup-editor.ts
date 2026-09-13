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
  /** Where on the pitch the dragged player would stand if dropped in this band. */
  xPercent: number;
  /** The marker line's own height, not the band's centre — see the note on `lineupDropSlots`. */
  yPercent: number;
  /** True for the band the finger is currently over. */
  lit: boolean;
};

/**
 * **A shirt at every place the player could land, instead of one bar where they will — CV-184.**
 *
 * **Owner:** *"greyed-out shirt at every valid drop slot, lighting as a player is dragged over it —
 * replacing the insertion bar."*
 *
 * The bar answered *where in this line* but never *what are my choices*, and on a phone there is no
 * hover to go looking with — a finger is already covering the answer. So every band gets a shirt
 * showing the position that band would give this player, and the one under the finger lights.
 *
 * **This changes what is drawn, not where anyone lands.** The placement rule is untouched: the lit
 * band's shirt sits at the live insertion point, and every other band shows the end of its line,
 * which is exactly where a drop with no insertion index goes. A band's shirt is therefore a promise
 * the existing `placeLineupPlayer` already keeps.
 *
 * **Both coordinates come from the marker geometry, not from the band.** A band is a hit area and
 * is taller than the row of players inside it, so centring the shirt in the band drew it above the
 * line it was promising — a decoration that lies about where the player lands.
 *
 * Nothing is returned with no player in hand, which keeps the pitch clean when nobody is placing —
 * the rule the bands already follow.
 */
export function lineupDropSlots(
  assignments: LineupAssignment[],
  playerId: string | null,
  targets: readonly LineupTarget[],
  hovered: { target: LineupTarget; insertionIndex: number } | null,
): LineupDropSlot[] {
  if (playerId === null) return [];
  const hoveredKey = hovered ? lineupTargetKey(hovered.target) : null;
  return targets.map((target) => {
    const key = lineupTargetKey(target);
    const rowSize = assignments.filter((assignment) =>
      assignment.playerId !== playerId
      && assignment.team === target.team
      && assignment.slot.position === target.position).length;
    const lit = key === hoveredKey;
    const index = lit && hovered
      ? Math.max(0, Math.min(rowSize, Math.floor(hovered.insertionIndex)))
      : rowSize;
    return {
      key,
      target,
      xPercent: lineupMarkerX(index, rowSize + 1, target.position),
      yPercent: lineupMarkerY(target.team, target.position),
      lit,
    };
  });
}
