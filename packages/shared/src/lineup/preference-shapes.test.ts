import { describe, expect, it } from 'vitest';
import { assignLineupSide, balanceLineup, extendManualLineup, fillLineupFormation, lineupSlots, lineupMarkerCoordinates, type ConfirmedLineupCandidate } from './index';
import type { Position } from '../types';

const roster: ConfirmedLineupCandidate[] = [
  { playerId: 'Seshie', rating: 80, positions: ['def', 'gk'], confirmedAt: '2026-10-22T12:00:00Z' },
  { playerId: 'Mante', rating: 80, positions: ['fwd'], confirmedAt: '2026-10-22T12:01:00Z' },
  { playerId: 'Nana', rating: 80, positions: ['mid'], confirmedAt: '2026-10-22T12:02:00Z' },
  { playerId: 'Gura', rating: 80, positions: ['fwd', 'mid'], confirmedAt: '2026-10-22T12:03:00Z' },
  { playerId: 'Michel', rating: 80, positions: ['mid', 'fwd'], confirmedAt: '2026-10-22T12:04:00Z' },
  { playerId: 'Tjay', rating: 80, positions: ['fwd'], confirmedAt: '2026-10-22T12:05:00Z' },
];
const sides = new Map(roster.map((p, i) => [p.playerId, i < 3 ? 'a' as const : 'b' as const]));

describe('#352 preference-driven shapes', () => {
  it('keeps all six reported players in a listed position without moving sides', () => {
    const assignments = fillLineupFormation(roster, null, sides);
    expect(assignments).toHaveLength(6);
    for (const row of assignments) {
      expect(roster.find(p => p.playerId === row.playerId)?.positions).toContain(row.slot.position);
      expect(row.team).toBe(sides.get(row.playerId));
    }
    expect(assignments.find(p => p.playerId === 'Seshie')?.slot.position).toBe('gk');
    expect(assignments.filter(p => p.team === 'b' && p.slot.position === 'fwd')).toHaveLength(2);
  });
  it('uses primary positions when two forwards and a midfielder can all stay primary', () => {
    expect(Object.fromEntries(assignLineupSide(roster.slice(3), 'b').map(p => [p.playerId, p.slot.position])))
      .toEqual({ Gura: 'fwd', Michel: 'mid', Tjay: 'fwd' });
  });
  it.each(Array.from({ length: 10 }, (_, i) => i + 2))('is deterministic, legal and neutral-default stable for %i per side', size => {
    for (const keeper of [false, true]) {
      const neutral = Array.from({ length: size }, (_, i) => ({ ...roster[0]!, playerId: `p${i.toString().padStart(2, '0')}`, positions: [] as Position[] }));
      if (keeper) neutral[0]!.positions = ['gk'];
      const mixed = neutral.map((p, i) => ({ ...p, positions: i === 0 && keeper ? ['gk'] as Position[]
        : (i % 3 === 0 ? ['fwd', 'mid'] : i % 3 === 1 ? ['mid', 'def'] : ['def', 'mid']) as Position[] }));
      for (const players of [neutral, mixed]) {
        const result = assignLineupSide(players, 'a');
        expect(assignLineupSide([...players].reverse(), 'a')).toEqual(result);
        expect(result).toHaveLength(size);
        expect(result.filter(p => p.slot.position === 'gk')).toHaveLength(Number(keeper));
        expect(new Set(result.map(p => `${p.slot.position}:${p.slot.ordinal}`)).size).toBe(size);
        for (const position of ['gk', 'def', 'mid', 'fwd'] as const) {
          const ordinals = result.filter(p => p.slot.position === position).map(p => p.slot.ordinal).sort((a,b) => a-b);
          expect(ordinals).toEqual(Array.from({ length: ordinals.length }, (_, i) => i + 1));
        }
      }
      if (!keeper) expect(assignLineupSide(neutral, 'a').map(p => p.slot)).toEqual(lineupSlots(size, false));
    }
  });
  it('keeps primary versus secondary priority without sacrificing a listed player for first choices', () => {
    const players = [
      { ...roster[0]!, playerId: 'keeper', positions: ['gk'] as Position[] },
      ...Array.from({ length: 3 }, (_, i) => ({ ...roster[1]!, playerId: `forward${i}` })),
      { ...roster[2]!, playerId: 'flex', positions: ['fwd', 'def'] as Position[] },
      { ...roster[2]!, playerId: 'mid', positions: ['mid'] as Position[] },
    ];
    const result = assignLineupSide(players, 'a');
    expect(result.every(p => players.find(player => player.playerId === p.playerId)?.positions.includes(p.slot.position))).toBe(true);
    expect(result.find(p => p.playerId === 'flex')?.slot.position).toBe('def');
  });
  it('uses the preference shape for automatic roster refills too', () => {
    const old = roster.map((p, i) => ({ playerId: p.playerId, team: sides.get(p.playerId)!,
      slot: { position: (i % 3 === 0 ? (i === 0 ? 'gk' : 'def') : i % 3 === 1 ? 'def' : 'mid') as Position, ordinal: 1 } }));
    const result = fillLineupFormation(roster, old, sides);
    expect(result.every(p => roster.find(player => player.playerId === p.playerId)?.positions.includes(p.slot.position))).toBe(true);
  });
  it('never moves controller placements or deliberate bench players during manual extension', () => {
    const manual = [{ playerId: 'Mante', team: 'b' as const, slot: { position: 'def' as const, ordinal: 3 } }];
    const result = extendManualLineup(roster, manual, sides, 22, true, ['Nana']);
    expect(result).toContainEqual(manual[0]);
    expect(result.some(p => p.playerId === 'Nana')).toBe(false);
  });
  it('keeps a neutral rating-only split identical and renders missing lines/two forwards in bounds', () => {
    const neutral = roster.map(p => ({ ...p, positions: [] }));
    expect(balanceLineup(neutral)).toEqual(balanceLineup([...neutral].reverse()));
    const markers = fillLineupFormation(roster, null, sides).map(p => ({ id: p.playerId, team: p.team, ...p.slot }));
    for (const marker of markers) {
      const point = lineupMarkerCoordinates(marker, markers);
      expect(point.xPercent).toBeGreaterThan(0);
      expect(point.xPercent).toBeLessThan(100);
      expect(point.yPercent).toBeGreaterThan(0);
      expect(point.yPercent).toBeLessThan(100);
    }
    const forwards = markers.filter(p => p.team === 'b' && p.position === 'fwd');
    expect(new Set(forwards.map(p => lineupMarkerCoordinates(p, markers).xPercent)).size).toBe(2);
  });
});
