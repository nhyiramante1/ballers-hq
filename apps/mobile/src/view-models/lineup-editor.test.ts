import type { LineupAssignment } from '@campus-ball/shared/contract';
import { describe, expect, it } from 'vitest';

import {
  dragGhostPoint,
  lineupTargetFromKey,
  lineupTargetKeyAt,
  normalizeLineupAssignments,
  placeLineupPlayer,
} from './lineup-editor';

describe('lineup drag geometry', () => {
  const rects = {
    'b:def': { x: 20, y: 80, width: 300, height: 60 },
    'a:fwd': { x: 20, y: 300, width: 300, height: 50 },
  };

  it('uses the same viewport rectangle at hover and drop boundaries', () => {
    expect(lineupTargetKeyAt(rects, 20, 80)).toBe('b:def');
    expect(lineupTargetKeyAt(rects, 320, 140)).toBe('b:def');
    expect(lineupTargetFromKey(lineupTargetKeyAt(rects, 120, 325))).toEqual({ team: 'a', position: 'fwd' });
    expect(lineupTargetKeyAt(rects, 120, 299)).toBeNull();
  });

  it('needs no scroll-offset correction after targets are measured in the viewport', () => {
    const afterScroll = { 'a:mid': { x: 12, y: 42, width: 280, height: 48 } };
    expect(lineupTargetKeyAt(afterScroll, 140, 60)).toBe('a:mid');
    expect(dragGhostPoint(140, 60, 164, 12)).toEqual({ x: 58, y: 72 });
  });

  it('rejects malformed target keys instead of inventing a destination', () => {
    expect(lineupTargetFromKey('a:keeper')).toBeNull();
    expect(lineupTargetFromKey('c:gk')).toBeNull();
    expect(lineupTargetFromKey('pitch:a:gk')).toEqual({ team: 'a', position: 'gk' });
    expect(lineupTargetFromKey('unknown:a:gk')).toBeNull();
    expect(lineupTargetFromKey('too:many:a:gk')).toBeNull();
  });
});

describe('lineup player movement', () => {
  const assignments: LineupAssignment[] = [
    { playerId: 'p1', team: 'a', slot: { position: 'def', ordinal: 1 } },
    { playerId: 'p2', team: 'a', slot: { position: 'def', ordinal: 3 } },
    { playerId: 'p3', team: 'b', slot: { position: 'mid', ordinal: 1 } },
  ];

  it('moves directly between positions on the same team and closes ordinal gaps', () => {
    const moved = placeLineupPlayer(assignments, 'p1', { team: 'a', position: 'mid' });
    expect(moved.find((item) => item.playerId === 'p1')).toEqual({ playerId: 'p1', team: 'a', slot: { position: 'mid', ordinal: 1 } });
    expect(moved.find((item) => item.playerId === 'p2')?.slot.ordinal).toBe(1);
    expect(assignments[0]?.slot.position).toBe('def');
  });

  it('moves directly across teams and appends after existing players in that zone', () => {
    const moved = placeLineupPlayer(assignments, 'p1', { team: 'b', position: 'mid' });
    expect(moved.filter((item) => item.team === 'b' && item.slot.position === 'mid')
      .sort((left, right) => left.slot.ordinal - right.slot.ordinal))
      .toEqual([
        { playerId: 'p3', team: 'b', slot: { position: 'mid', ordinal: 1 } },
        { playerId: 'p1', team: 'b', slot: { position: 'mid', ordinal: 2 } },
      ]);
  });

  it('places an unassigned player and normalizes legacy ordinal gaps', () => {
    expect(placeLineupPlayer(assignments, 'p4', { team: 'b', position: 'gk' }))
      .toContainEqual({ playerId: 'p4', team: 'b', slot: { position: 'gk', ordinal: 1 } });
    expect(normalizeLineupAssignments(assignments).find((item) => item.playerId === 'p2')?.slot.ordinal).toBe(2);
  });
});
