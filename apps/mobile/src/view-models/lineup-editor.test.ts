import type { LineupAssignment } from '@campus-ball/shared/contract';
import { lineupMarkerY } from '@campus-ball/shared/lineup';
import { describe, expect, it } from 'vitest';

import {
  dragGhostPoint,
  lineupDropPlacement,
  lineupDropSlots,
  lineupInsertionAnchorPlayerId,
  lineupInsertionMarkerX,
  lineupInsertionIndex,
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

  it('maps the drop x to the nearest rendered slot in the completed row', () => {
    const rect = { x: 20, y: 80, width: 300, height: 60 };
    // Three defenders render at 20%, 50%, and 80% of the measured band.
    expect(lineupInsertionIndex(rect, 78, 2, 'def')).toBe(0);
    expect(lineupInsertionIndex(rect, 170, 2, 'def')).toBe(1);
    expect(lineupInsertionIndex(rect, 262, 2, 'def')).toBe(2);
  });

  it('clamps outside drops and falls back to append for an unusable measurement', () => {
    const rect = { x: 20, y: 80, width: 300, height: 60 };
    expect(lineupInsertionIndex(rect, -100, 1, 'mid')).toBe(0);
    expect(lineupInsertionIndex(rect, 900, 1, 'mid')).toBe(1);
    expect(lineupInsertionIndex({ ...rect, width: 0 }, 20, 2, 'mid')).toBe(2);
    expect(lineupInsertionIndex(rect, 170, 0, 'mid')).toBe(0);
  });

  it('turns one measured drop into a target and insertion while excluding the moving player', () => {
    const assignments: LineupAssignment[] = [
      { playerId: 'left', team: 'a', slot: { position: 'def', ordinal: 1 } },
      { playerId: 'moving', team: 'a', slot: { position: 'def', ordinal: 2 } },
    ];
    expect(lineupDropPlacement(
      { 'pitch:a:def': { x: 20, y: 80, width: 300, height: 60 } },
      assignments,
      'moving',
      300,
      100,
    )).toEqual({ target: { team: 'a', position: 'def' }, insertionIndex: 1 });
    expect(lineupDropPlacement({}, assignments, 'moving', 300, 100)).toBeNull();
  });

  it('places the pitch indicator at the exact marker slot after excluding the moving player', () => {
    const assignments: LineupAssignment[] = [
      { playerId: 'left', team: 'a', slot: { position: 'def', ordinal: 1 } },
      { playerId: 'moving', team: 'a', slot: { position: 'def', ordinal: 2 } },
    ];

    expect(lineupInsertionMarkerX(assignments, 'moving', { team: 'a', position: 'def' }, 1)).toBe(74);
    expect(lineupInsertionMarkerX(assignments, 'new', { team: 'a', position: 'def' }, 1)).toBe(50);
  });

  it('anchors the list divider against the row after removing the moving player', () => {
    const assignments: LineupAssignment[] = [
      { playerId: 'left', team: 'a', slot: { position: 'def', ordinal: 1 } },
      { playerId: 'moving', team: 'a', slot: { position: 'def', ordinal: 2 } },
      { playerId: 'right', team: 'a', slot: { position: 'def', ordinal: 3 } },
    ];

    expect(lineupInsertionAnchorPlayerId(assignments, 'moving', { team: 'a', position: 'def' }, 1)).toBe('right');
    expect(lineupInsertionAnchorPlayerId(assignments, 'moving', { team: 'a', position: 'def' }, 2)).toBeNull();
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

  it('reorders within a line at an explicit insertion index', () => {
    const moved = placeLineupPlayer(assignments, 'p2', { team: 'a', position: 'def' }, 0);
    expect(moved.filter((item) => item.team === 'a' && item.slot.position === 'def')
      .sort((left, right) => left.slot.ordinal - right.slot.ordinal))
      .toEqual([
        { playerId: 'p2', team: 'a', slot: { position: 'def', ordinal: 1 } },
        { playerId: 'p1', team: 'a', slot: { position: 'def', ordinal: 2 } },
      ]);
    expect(assignments[1]?.slot.ordinal).toBe(3);
  });

  it('inserts between destination players when moving across lines', () => {
    const withSecondMidfielder = [
      ...assignments,
      { playerId: 'p4', team: 'b', slot: { position: 'mid', ordinal: 2 } },
    ] satisfies LineupAssignment[];
    const moved = placeLineupPlayer(withSecondMidfielder, 'p1', { team: 'b', position: 'mid' }, 1);
    expect(moved.filter((item) => item.team === 'b' && item.slot.position === 'mid')
      .sort((left, right) => left.slot.ordinal - right.slot.ordinal)
      .map((item) => `${item.playerId}:${item.slot.ordinal}`))
      .toEqual(['p3:1', 'p1:2', 'p4:3']);
  });

  it('places an unassigned player and normalizes legacy ordinal gaps', () => {
    expect(placeLineupPlayer(assignments, 'p4', { team: 'b', position: 'gk' }))
      .toContainEqual({ playerId: 'p4', team: 'b', slot: { position: 'gk', ordinal: 1 } });
    expect(normalizeLineupAssignments(assignments).find((item) => item.playerId === 'p2')?.slot.ordinal).toBe(2);
  });
});

describe('lineupDropSlots', () => {
  const targets = [
    { team: 'a', position: 'gk' },
    { team: 'a', position: 'mid' },
    { team: 'b', position: 'mid' },
  ] as const;

  const roster = [
    { playerId: 'p1', team: 'b', slot: { position: 'mid', ordinal: 1 } },
    { playerId: 'p2', team: 'b', slot: { position: 'mid', ordinal: 2 } },
    { playerId: 'p3', team: 'a', slot: { position: 'gk', ordinal: 1 } },
  ] satisfies LineupAssignment[];

  it('draws nothing when no player is in hand', () => {
    expect(lineupDropSlots(roster, null, targets, null)).toEqual([]);
  });

  it('offers one shirt per band, so the choices are all visible at once', () => {
    const slots = lineupDropSlots(roster, 'p9', targets, null);
    expect(slots.map((slot) => slot.key)).toEqual(['a:gk', 'a:mid', 'b:mid']);
    expect(slots.every((slot) => slot.lit)).toBe(false);
  });

  it('lights exactly the band under the finger', () => {
    const slots = lineupDropSlots(roster, 'p9', targets, {
      target: { team: 'b', position: 'mid' },
      insertionIndex: 1,
    });
    expect(slots.filter((slot) => slot.lit).map((slot) => slot.key)).toEqual(['b:mid']);
  });

  /**
   * The shirt has to stand where the player will actually stand, or it is a decoration that lies.
   * Both halves are pinned: the lit band follows the live insertion point, and an unlit band shows
   * the end of its line — which is where a drop carrying no insertion index lands.
   */
  it('puts each shirt where that band would actually place the player', () => {
    const hovered = { target: { team: 'b', position: 'mid' }, insertionIndex: 1 } as const;
    const slots = lineupDropSlots(roster, 'p9', targets, hovered);
    const lit = slots.find((slot) => slot.key === 'b:mid');
    expect(lit?.xPercent).toBe(lineupInsertionMarkerX(roster, 'p9', hovered.target, 1));
    const unlit = slots.find((slot) => slot.key === 'a:gk');
    expect(unlit?.xPercent).toBe(
      lineupInsertionMarkerX(roster, 'p9', { team: 'a', position: 'gk' }, 1),
    );
  });

  /**
   * Dragging someone already in a line must not count them twice: the line they are leaving has
   * one fewer player while they are in the air.
   */
  it('excludes the dragged player from the line they came from', () => {
    const slots = lineupDropSlots(roster, 'p1', targets, null);
    const fromTheirOwnLine = slots.find((slot) => slot.key === 'b:mid');
    expect(fromTheirOwnLine?.xPercent).toBe(
      lineupInsertionMarkerX(roster, 'p1', { team: 'b', position: 'mid' }, 1),
    );
  });

  it('clamps an insertion index that ran past the end of the line', () => {
    const slots = lineupDropSlots(roster, 'p9', targets, {
      target: { team: 'b', position: 'mid' },
      insertionIndex: 99,
    });
    expect(slots.find((slot) => slot.key === 'b:mid')?.xPercent).toBe(
      lineupInsertionMarkerX(roster, 'p9', { team: 'b', position: 'mid' }, 2),
    );
  });
});

describe('lineupDropSlots vertical placement', () => {
  const targets = [
    { team: 'a', position: 'gk' },
    { team: 'b', position: 'fwd' },
  ] as const;

  /**
   * The bands are hit areas and are taller than the row of players inside them. Taking the band's
   * centre drew every shirt above the line it was promising.
   */
  it('stands each shirt on its own marker line, not in the middle of the band', () => {
    const slots = lineupDropSlots([], 'p9', targets, null);
    expect(slots.find((slot) => slot.key === 'a:gk')?.yPercent).toBe(lineupMarkerY('a', 'gk'));
    expect(slots.find((slot) => slot.key === 'b:fwd')?.yPercent).toBe(lineupMarkerY('b', 'fwd'));
  });
});
