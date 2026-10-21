import type { MatchPlayer } from '@campus-ball/shared/contract';
import type { LineupAssignment } from '@campus-ball/shared/contract';
import { lineupMarkerX, lineupMarkerY } from '@campus-ball/shared/lineup';
import { projectedMarkerPoint } from './angled-pitch';
import { describe, expect, it } from 'vitest';

import {
  dragGhostPoint,
  benchLineupPlayer,
  substituteLineupPlayer,
  swapLineupPlayers,
  lineupDropPlacement,
  editorDropSlot,
  lineupEditorState,
  lineupDropSlot,
  lineupInsertionAnchorPlayerId,
  lineupInsertionMarkerX,
  lineupInsertionIndex,
  lineupTargetFromKey,
  lineupTargetKeyAt,
  normalizeLineupAssignments,
  placeLineupPlayer, initialAssignments } from './lineup-editor';

describe('pitch and bench moves', () => {
  const rows: LineupAssignment[] = [1, 2, 3].map((ordinal) => ({ playerId: `p${ordinal}`, team: 'a', slot: { position: 'mid', ordinal } }));
  it('closes ordinal gaps when benching the middle player and leaves the input untouched', () => {
    expect(benchLineupPlayer(rows, 'p2').map(p => [p.playerId, p.slot.ordinal])).toEqual([['p1', 1], ['p3', 2]]);
    expect(rows.map(p => p.slot.ordinal)).toEqual([1, 2, 3]);
  });
  it('substitutes directly into the outgoing shirt and preserves the other slots', () => {
    expect(substituteLineupPlayer(rows, 'bench', 'p2')).toEqual([rows[0], { ...rows[1], playerId: 'bench' }, rows[2]]);
    expect(substituteLineupPlayer(rows, 'p1', 'p2')).toBe(rows);
  });
  it('swaps two exact slots across teams without changing team sizes or mutating inputs', () => {
    const initial: LineupAssignment[] = [...rows, { playerId: 'away', team: 'b', slot: { position: 'gk', ordinal: 1 } }];
    const next = swapLineupPlayers(initial, 'p2', 'away');
    expect(next.find(p => p.playerId === 'p2')).toMatchObject({ team: 'b', slot: { position: 'gk', ordinal: 1 } });
    expect(next.find(p => p.playerId === 'away')).toMatchObject({ team: 'a', slot: { position: 'mid', ordinal: 2 } });
    expect(initial[1]?.team).toBe('a');
    expect(swapLineupPlayers(rows, 'bench', 'p2')).toEqual(substituteLineupPlayer(rows, 'bench', 'p2'));
    expect(swapLineupPlayers(rows, 'p1', 'p1')).toBe(rows);
    expect(swapLineupPlayers(rows, 'p1', 'absent')).toBe(rows);
  });
});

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
  it('snaps within twelve points, chooses the nearest zone, and refuses a distant drop', () => {
    expect(lineupTargetKeyAt(rects, 120, 299, 12)).toBe('a:fwd');
    expect(lineupTargetKeyAt(rects, 8, 325, 12)).toBe('a:fwd');
    expect(lineupTargetKeyAt(rects, 7, 325, 12)).toBeNull();
    expect(lineupTargetKeyAt(rects, 120, 200, 12)).toBeNull();
    const near = { 'pitch:a:mid': { x: 0, y: 0, width: 100, height: 40 }, 'pitch:a:def': { x: 0, y: 50, width: 100, height: 40 } };
    expect(lineupTargetKeyAt(near, 50, 43, 12)).toBe('pitch:a:mid');
    expect(lineupDropPlacement(near, [], 'p1', 50, 43, 12)?.target).toEqual({ team: 'a', position: 'mid' });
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

describe('lineupDropSlot', () => {
  const roster = [
    { playerId: 'p1', team: 'b', slot: { position: 'mid', ordinal: 1 } },
    { playerId: 'p2', team: 'b', slot: { position: 'mid', ordinal: 2 } },
    { playerId: 'p3', team: 'a', slot: { position: 'gk', ordinal: 1 } },
  ] satisfies LineupAssignment[];
  const midB = { team: 'b', position: 'mid' } as const;

  it('draws nothing when no player is in hand', () => {
    expect(lineupDropSlot(roster, null, { target: midB, insertionIndex: 0 })).toBeNull();
  });

  /**
   * The owner's rejection of the first pass: picking a player up lit every band at once and each
   * one advertised a default position nobody had chosen.
   */
  it('draws nothing until the finger is over a band', () => {
    expect(lineupDropSlot(roster, 'p9', null)).toBeNull();
  });

  it('draws exactly the band under the finger', () => {
    const slot = lineupDropSlot(roster, 'p9', { target: midB, insertionIndex: 1 });
    expect(slot?.key).toBe('b:mid');
  });

  /**
   * The shirt has to stand where the player will actually stand, or it is a decoration that lies.
   */
  it('puts the shirt where the drop would actually place the player', () => {
    const slot = lineupDropSlot(roster, 'p9', { target: midB, insertionIndex: 1 });
    expect(slot?.xPercent).toBe(lineupInsertionMarkerX(roster, 'p9', midB, 1));
    expect(slot?.yPercent).toBe(lineupMarkerY('b', 'mid'));
  });

  /**
   * The bands are hit areas and are taller than the row inside them; the band centre drew the
   * shirt above the line it was promising.
   */
  it('stands the shirt on the marker line, not in the middle of the band', () => {
    const gkA = { team: 'a', position: 'gk' } as const;
    const slot = lineupDropSlot(roster, 'p9', { target: gkA, insertionIndex: 0 });
    expect(slot?.yPercent).toBe(lineupMarkerY('a', 'gk'));
  });

  it('excludes the dragged player from the line they came from', () => {
    const slot = lineupDropSlot(roster, 'p1', { target: midB, insertionIndex: 1 });
    expect(slot?.xPercent).toBe(lineupInsertionMarkerX(roster, 'p1', midB, 1));
  });

  it('clamps an insertion index that ran past the end of the line', () => {
    const slot = lineupDropSlot(roster, 'p9', { target: midB, insertionIndex: 99 });
    expect(slot?.xPercent).toBe(lineupInsertionMarkerX(roster, 'p9', midB, 2));
  });
});

describe('editorDropSlot — drag identity outranks a stale tap selection', () => {
  const MID_B = { team: 'b', position: 'mid' } as const;

  /**
   * Codex Third's P1, reproduced. `beginDrag` sets the dragging id but does not clear an earlier
   * tap selection, so the screen's old `selectedPlayerId ?? draggingPlayerId` drew the shirt for
   * the tapped player while hover and the drop both used the dragged one.
   *
   * The two only disagree when the tapped player sits in the hovered row and the dragged one does
   * not: excluding the wrong player changes the row's size, and the shirt moves.
   */
  const roster = [
    { playerId: 'tapped', team: 'b', slot: { position: 'mid', ordinal: 1 } },
    { playerId: 'bystander', team: 'b', slot: { position: 'mid', ordinal: 2 } },
    { playerId: 'dragged', team: 'a', slot: { position: 'gk', ordinal: 1 } },
  ] satisfies LineupAssignment[];

  const hoveredPlacement = { surface: 'pitch', target: MID_B, insertionIndex: 1 } as const;

  it('draws the shirt where the dragged player actually lands, not the tapped one', () => {
    const slot = editorDropSlot({
      assignments: roster,
      draggingPlayerId: 'dragged',
      selectedPlayerId: 'tapped',
      hoveredPlacement,
    });

    // Where `placeLineupPlayer` really puts the dragged player, read back from the result.
    const placed = placeLineupPlayer(roster, 'dragged', MID_B, 1);
    const row = placed
      .filter((entry) => entry.team === MID_B.team && entry.slot.position === MID_B.position)
      .sort((left, right) => left.slot.ordinal - right.slot.ordinal);
    const landedIndex = row.findIndex((entry) => entry.playerId === 'dragged');

    expect(slot?.xPercent).toBe(lineupMarkerX(landedIndex, row.length, MID_B.position));
  });

  it('disagrees with the shirt the stale selection would have drawn', () => {
    const correct = editorDropSlot({
      assignments: roster,
      draggingPlayerId: 'dragged',
      selectedPlayerId: 'tapped',
      hoveredPlacement,
    });
    const whatTheBugDrew = lineupDropSlot(roster, 'tapped', {
      target: MID_B,
      insertionIndex: 1,
    });
    expect(correct?.xPercent).not.toBe(whatTheBugDrew?.xPercent);
  });

  it('still uses the tap selection when nothing is being dragged', () => {
    const slot = editorDropSlot({
      assignments: roster,
      draggingPlayerId: null,
      selectedPlayerId: 'tapped',
      hoveredPlacement,
    });
    expect(slot).not.toBeNull();
  });

  it('draws nothing while the finger is over a team section rather than the pitch', () => {
    const slot = editorDropSlot({
      assignments: roster,
      draggingPlayerId: 'dragged',
      selectedPlayerId: null,
      hoveredPlacement: { surface: 'section', target: MID_B, insertionIndex: 1 },
    });
    expect(slot).toBeNull();
  });

  it('draws nothing with nobody in hand', () => {
    expect(editorDropSlot({
      assignments: roster,
      draggingPlayerId: null,
      selectedPlayerId: null,
      hoveredPlacement,
    })).toBeNull();
  });
});

describe('one goalkeeper per team', () => {
  const GK_A = { team: 'a', position: 'gk' } as const;

  const roster = [
    { playerId: 'keeper', team: 'a', slot: { position: 'gk', ordinal: 1 } },
    { playerId: 'defender', team: 'a', slot: { position: 'def', ordinal: 1 } },
    { playerId: 'their-keeper', team: 'b', slot: { position: 'gk', ordinal: 1 } },
  ] satisfies LineupAssignment[];

  /**
   * The owner's standing bug: `lineupSlots` has always generated exactly one `gk` per team, so the
   * balancer could not produce two — only a hand-placed drop could, because placement enforced no
   * capacity at all.
   */
  it('never leaves two players in one goal', () => {
    const placed = placeLineupPlayer(roster, 'defender', GK_A);
    const keepers = placed.filter((entry) => entry.team === 'a' && entry.slot.position === 'gk');
    expect(keepers).toHaveLength(1);
    expect(keepers[0]?.playerId).toBe('defender');
  });

  it('returns the displaced keeper to the pool rather than refusing the drop', () => {
    const placed = placeLineupPlayer(roster, 'defender', GK_A);
    expect(placed.some((entry) => entry.playerId === 'keeper')).toBe(false);
  });

  it('leaves the other team’s keeper alone', () => {
    const placed = placeLineupPlayer(roster, 'defender', GK_A);
    expect(placed.filter((entry) => entry.team === 'b' && entry.slot.position === 'gk'))
      .toHaveLength(1);
  });

  it('does not evict the keeper when they are re-placed into their own goal', () => {
    const placed = placeLineupPlayer(roster, 'keeper', GK_A);
    expect(placed.filter((entry) => entry.team === 'a' && entry.slot.position === 'gk'))
      .toHaveLength(1);
    expect(placed.some((entry) => entry.playerId === 'keeper')).toBe(true);
  });

  it('still lets outfield lines hold several players, which scale with the squad', () => {
    const placed = placeLineupPlayer(roster, 'keeper', { team: 'a', position: 'def' });
    expect(placed.filter((entry) => entry.team === 'a' && entry.slot.position === 'def'))
      .toHaveLength(2);
  });
});

describe('the drop marker and the goalkeeper rule cannot disagree', () => {
  const GK_A = { team: 'a', position: 'gk' } as const;
  const roster = [
    { playerId: 'keeper', team: 'a', slot: { position: 'gk', ordinal: 1 } },
    { playerId: 'defender', team: 'a', slot: { position: 'def', ordinal: 1 } },
  ] satisfies LineupAssignment[];

  /**
   * Codex Third's P1, retained exactly: the preview drew a two-player goalkeeper row and promised
   * **64%**, then the drop evicted the sitting keeper and stood the replacement alone at **50%**.
   * The preview is now the placement, so the two cannot drift again.
   */
  it('previews the occupied goal at the point the drop actually lands on', () => {
    const slot = lineupDropSlot(roster, 'defender', { target: GK_A, insertionIndex: 0 });

    const placed = placeLineupPlayer(roster, 'defender', GK_A, 0);
    const row = placed
      .filter((entry) => entry.team === 'a' && entry.slot.position === 'gk')
      .sort((left, right) => left.slot.ordinal - right.slot.ordinal);
    expect(row.map((entry) => entry.playerId)).toEqual(['defender']);

    expect(slot?.xPercent).toBe(lineupMarkerX(0, row.length, 'gk'));
    expect(slot?.xPercent).toBe(50);
  });

  /**
   * The general form of the same promise, so it holds for any capacity rule added later rather
   * than only for goalkeepers.
   */
  it('always draws the shirt where the player ends up, across every line', () => {
    const crowded = [
      ...roster,
      { playerId: 'mid1', team: 'a', slot: { position: 'mid', ordinal: 1 } },
      { playerId: 'mid2', team: 'a', slot: { position: 'mid', ordinal: 2 } },
    ] satisfies LineupAssignment[];

    for (const position of ['gk', 'def', 'mid', 'fwd'] as const) {
      for (const insertionIndex of [0, 1, 5]) {
        const target = { team: 'a', position } as const;
        const slot = lineupDropSlot(crowded, 'newcomer', { target, insertionIndex });
        const placed = placeLineupPlayer(crowded, 'newcomer', target, insertionIndex);
        const row = placed
          .filter((entry) => entry.team === 'a' && entry.slot.position === position)
          .sort((left, right) => left.slot.ordinal - right.slot.ordinal);
        const landed = row.findIndex((entry) => entry.playerId === 'newcomer');
        expect(slot?.xPercent).toBe(lineupMarkerX(landed, row.length, position));
      }
    }
  });
});

describe('lineupEditorState — the three mutations that got through', () => {
  const MID_A = { team: 'a', position: 'mid' } as const;

  const bothSides = [
    { playerId: 'h1', team: 'a', slot: { position: 'gk', ordinal: 1 } },
    { playerId: 'h2', team: 'a', slot: { position: 'mid', ordinal: 1 } },
    { playerId: 'h3', team: 'a', slot: { position: 'def', ordinal: 1 } },
    { playerId: 'h4', team: 'a', slot: { position: 'fwd', ordinal: 1 } },
    { playerId: 'h5', team: 'a', slot: { position: 'mid', ordinal: 2 } },
    { playerId: 'a1', team: 'b', slot: { position: 'gk', ordinal: 1 } },
    { playerId: 'a2', team: 'b', slot: { position: 'mid', ordinal: 1 } },
    { playerId: 'a3', team: 'b', slot: { position: 'def', ordinal: 1 } },
  ] satisfies LineupAssignment[];

  const ask = (over: Partial<Parameters<typeof lineupEditorState>[0]> = {}) => lineupEditorState({
    editable: ['a'],
    assignments: bothSides,
    complete: true,
    balanced: false,
    angled: true,
    hovered: { target: MID_A, insertionIndex: 0, surface: 'pitch' },
    playerInHand: 'h9',
    project: projectedMarkerPoint,
    ...over,
  });

  /**
   * **Mutation 2, which passed 4 files / 57 tests.** Sending the full roster back to the pitch made
   * placed opponent markers visible and interactive again on a pitch claiming one side.
   */
  it('draws only the editable side, and still submits the opponent', () => {
    const state = ask();
    expect(state.shownPlayers).toEqual(['h1', 'h2', 'h3', 'h4', 'h5']);
    expect(state.submittedPlayers).toContain('a1');
    expect(state.submittedPlayers).toHaveLength(8);
  });

  /**
   * **Mutation 3, which passed 2 files / 46 tests.** `saveReady = complete && balanced` disables a
   * valid uneven fixed-side lineup and tells a controller to rebalance teams they cannot move a
   * player between. 5-v-3 here, deliberately unbalanced.
   */
  it('enables Save on an uneven fixed side, and still requires balance when both sides are owned', () => {
    expect(ask().saveReady).toBe(true);
    expect(ask({ editable: ['a', 'b'] }).saveReady).toBe(false);
    expect(ask({ editable: ['a', 'b'], balanced: true }).saveReady).toBe(true);
  });

  /**
   * **The bench — owner, 2026-09-22.** Nine confirmed players in a seven-a-side used to be
   * unsaveable, because Save demanded a slot for every one of them. What it demands now is that
   * somebody is on the pitch.
   */
  it('saves a side with players left on the bench, and refuses an empty pitch', () => {
    expect(ask({ complete: false }).saveReady).toBe(true);
    expect(ask({ assignments: [] }).saveReady).toBe(false);
    expect(ask({ assignments: bothSides.filter((entry) => entry.team === 'b') }).saveReady).toBe(false);
  });

  /**
   * **Mutation 1, which passed 4 files / 43 tests.** The hover shirt drawn from flat coordinates
   * while bands and markers were projected stopped marking where the drop would land.
   */
  it('draws the hover shirt where the projection puts it, not where the flat rule does', () => {
    const projected = ask().dropPoint;
    const flat = ask({ angled: false }).dropPoint;
    expect(projected).not.toBeNull();
    expect(flat).not.toBeNull();
    expect(projected!.yPercent).not.toBeCloseTo(flat!.yPercent, 1);
    expect(projected).toEqual(
      projectedMarkerPoint({ xPercent: flat!.xPercent, yPercent: flat!.yPercent }, 'a', true),
    );
  });

  it('draws no shirt with nobody in hand', () => {
    expect(ask({ playerInHand: null }).dropPoint).toBeNull();
  });

  it('draws no shirt while the finger is over a team section', () => {
    expect(ask({ hovered: { target: MID_A, insertionIndex: 0, surface: 'section' } }).dropPoint)
      .toBeNull();
  });
});

/** Owner, 2026-09-15: after auto-balance in a squad match, Edit showed every player unassigned. */
describe('initialAssignments', () => {
  const row = (id: string, squadId: string, slot: { position: 'gk' | 'def' | 'mid' | 'fwd'; ordinal: number } | null, team: 'a' | 'b' | null = null) =>
    ({ id, squadId, team, lineupSlot: slot, rsvp: 'in', isVerified: true, checkedInAt: null, source: 'app', userId: id }) as unknown as MatchPlayer;

  it('keeps a complete side-owned lineup whose rows carry no team letter', () => {
    const own = [row('h1', 'home', { position: 'gk', ordinal: 1 }), row('h2', 'home', { position: 'fwd', ordinal: 1 })];
    expect(initialAssignments(own, ['a'], () => 'a').map((a) => [a.playerId, a.team])).toEqual([['h1', 'a'], ['h2', 'a']]);
  });

  it('from the away chair too', () => {
    const own = [row('a1', 'away', { position: 'gk', ordinal: 1 }), row('a2', 'away', { position: 'def', ordinal: 1 })];
    expect(initialAssignments(own, ['b'], () => 'b')).toHaveLength(2);
  });

  /**
   * Owner, 2026-09-22: opening Edit on the demo's nine-a-side hero showed an empty pitch and nine
   * players waiting. Keeping the seven who are placed is the whole point of a bench.
   */
  it('keeps the placed players and leaves the rest on the bench', () => {
    const rows = [row('h1', 'home', { position: 'gk', ordinal: 1 }), row('h2', 'home', null)];
    expect(initialAssignments(rows, ['a'], () => 'a')).toEqual([{ playerId: 'h1', team: 'a', slot: { position: 'gk', ordinal: 1 } }]);
  });

  it('starts empty only when nobody is placed at all', () => {
    expect(initialAssignments([row('h1', 'home', null), row('h2', 'home', null)], ['a'], () => 'a')).toEqual([]);
  });
});


it('initializes a manually placed coming-later player and keeps unplaced arrivals off the pitch', () => {
  const players = [
    { id: 'placed', rsvp: 'in', isVerified: true, arrangedArrivalAt: '2026-10-20T20:20:00Z', checkedInAt: null,
      team: 'a', lineupSlot: { position: 'mid', ordinal: 1 } },
    { id: 'benched', rsvp: 'in', isVerified: true, arrangedArrivalAt: '2026-10-20T20:20:00Z', checkedInAt: null,
      team: null, lineupSlot: null },
  ] as MatchPlayer[];
  expect(initialAssignments(players)).toEqual([{ playerId: 'placed', team: 'a', slot: { position: 'mid', ordinal: 1 } }]);
});
