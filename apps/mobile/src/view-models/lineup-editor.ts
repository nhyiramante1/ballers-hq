import type { Position, Team } from '@campus-ball/shared';
import type { LineupAssignment } from '@campus-ball/shared/contract';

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
): LineupAssignment[] {
  const next = assignments.map((assignment) => ({ ...assignment, slot: { ...assignment.slot } }));
  const moving = next.find((assignment) => assignment.playerId === playerId);
  if (moving) {
    moving.team = target.team;
    moving.slot = { position: target.position, ordinal: next.length + 1 };
  } else {
    next.push({ playerId, team: target.team, slot: { position: target.position, ordinal: next.length + 1 } });
  }
  return normalizeLineupAssignments(next);
}

function isPosition(value: string | undefined): value is Position {
  return value === 'gk' || value === 'def' || value === 'mid' || value === 'fwd';
}
