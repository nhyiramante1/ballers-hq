import type { MatchPlayer } from '@campus-ball/shared/contract';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

/**
 * `expo-image` reads `__DEV__` at module load, which vitest does not define — the CN-15 wall. The
 * angled pitch reaches it through `formation-pitch`, whose real jersey artwork it now shares.
 */
vi.mock('expo-image', () => ({ Image: 'img' }));

import { AngledFormationPitch } from './angled-formation-pitch';
import { DENSITY_FACTOR, LineupMarkerContent, markerBox } from './marker-content';
import { PlayerJersey } from './jersey';
import { FlatPitchSurface } from './flat-pitch-surface';
import { AngledPitchSurface } from './angled-pitch-surface';
import { assignLineupSide } from '@campus-ball/shared/lineup';

type TestElement = ReactElement<Record<string, unknown> & { children?: unknown }>;

function walk(node: unknown): TestElement[] {
  if (node === null || node === undefined || typeof node === 'boolean') return [];
  if (Array.isArray(node)) return node.flatMap(walk);
  if (typeof node !== 'object') return [];
  const element = node as TestElement;
  return [element, ...walk(element.props?.children)];
}

/** A marker is the only node styled with an inline `top`/`left` pair. */
type Placement = { left: string; top: string; transform: { scale?: number }[] };

function placements(node: unknown): Placement[] {
  return walk(node)
    .flatMap((element) => {
      const style = element.props?.style;
      if (!Array.isArray(style)) return [];
      const inline = style.find(
        (entry): entry is Placement =>
          typeof entry === 'object' && entry !== null && 'top' in entry && 'left' in entry,
      );
      return inline ? [inline] : [];
    });
}

/** JSX interpolation splits a sentence into parts, so a text node's children are joined back. */
function texts(node: unknown): string[] {
  return walk(node)
    .map((element) => element.props?.children)
    .map((child) =>
      typeof child === 'string'
        ? child
        : Array.isArray(child) && child.every((part) => typeof part === 'string')
          ? child.join('')
          : null,
    )
    .filter((child): child is string => child !== null);
}

function player(id: string, name: string, slot: MatchPlayer['lineupSlot']): MatchPlayer {
  return {
    id,
    squadId: 'squad-home',
    userId: id,
    displayName: name,
    avatarUrl: null,
    rsvp: 'in',
    rsvpAt: '2026-09-13T10:00:00.000Z',
    source: 'app',
    isVerified: true,
    checkedInAt: null,
    attendance: 'unknown',
    team: null,
    lineupSlot: slot,
    badge: 'new',
  };
}

const lineup = [
  player('p1', 'Marcus Hale', { position: 'gk', ordinal: 1 }),
  player('p2', 'Danny Okafor', { position: 'def', ordinal: 1 }),
  player('p3', 'Theo Brandt', { position: 'mid', ordinal: 1 }),
  player('p4', 'Sam Whitaker', { position: 'fwd', ordinal: 1 }),
];

describe('AngledFormationPitch', () => {
  it('draws only the players who have been placed', () => {
    const output = AngledFormationPitch({
      players: [...lineup, player('p5', 'Unplaced Player', null)],
      squadName: 'Riverside FC',
      colour: 'green',
    });
    expect(placements(output)).toHaveLength(4);
    expect(texts(output)).not.toContain('Unplaced');
  });

  /**
   * The defect this pins: the shared geometry keeps a team inside its own half, so before
   * `ownHalfAcrossPitch` the four lines were drawn about twelve points apart and the shirts
   * overlapped each other.
   */
  it('separates the formation lines down the pitch, keeper nearest', () => {
    const output = AngledFormationPitch({ players: lineup, squadName: 'Riverside FC', colour: 'green' });
    const tops = placements(output).map((entry) => Number.parseFloat(entry.top));
    expect(tops[0]).toBeGreaterThan(tops[3]!);
    for (let index = 1; index < tops.length; index += 1) {
      expect(tops[index - 1]! - tops[index]!).toBeGreaterThan(12);
    }
  });

  it('draws the far players smaller than the near ones', () => {
    const output = AngledFormationPitch({ players: lineup, squadName: 'Riverside FC', colour: 'green' });
    const scales = walk(output).filter((element) => element.type === LineupMarkerContent)
      .map((marker) => marker.props.scale as number);
    expect(scales[0]).toBeGreaterThan(scales[3]!);
  });

  // Owner, 2026-09-30 ("why is the pitch a little blurred"): sized at the perspective scale, never
  // shrunk with a transform, which resamples the text.
  it('sizes each marker instead of scaling it', () => {
    const output = AngledFormationPitch({ players: lineup, squadName: 'Riverside FC', colour: 'green' });
    for (const entry of placements(output)) {
      expect(entry.transform.some((step) => 'scale' in step)).toBe(false);
    }
  });

  it('multiplies density and perspective through every marker layer', () => {
    const scale = 0.8;
    const factor = DENSITY_FACTOR.dense * scale;
    const output = LineupMarkerContent({
      player: lineup[0]!, colour: 'green', isViewer: false, density: 'dense', scale,
    });
    const rootStyle = output.props.style as object[];
    const jersey = walk(output).find((element) => element.type === PlayerJersey);

    expect(rootStyle).toContainEqual(markerBox(factor));
    expect(jersey?.props.scale).toBe(factor);
    expect(rootStyle.some((style) => 'transform' in style)).toBe(false);
  });

  /**
   * The owner read the old drawn rectangle as a square rather than a shirt. The marker now uses
   * the same artwork a placed player wears, so the two drawings cannot drift apart.
   */
  it('renders the flat pitch’s own player template rather than a second one', () => {
    const output = AngledFormationPitch({ players: lineup, squadName: 'Riverside FC', colour: 'green' });
    const markers = walk(output).filter((element) => element.type === LineupMarkerContent);
    expect(markers).toHaveLength(4);
    expect(markers.every((marker) => marker.props.colour === 'green')).toBe(true);
  });

  it('says whose lineup this is and that the other squad is missing', () => {
    const output = AngledFormationPitch({ players: lineup, squadName: 'Riverside FC', colour: 'green' });
    expect(texts(output)).toContain('Riverside FC · the other squad has not shared theirs');
  });
});

describe('the empty own side', () => {
  /**
   * The owner's note: with nobody placed the pitch was empty and still blamed the opposition for a
   * gap only this squad can close.
   */
  it('reports its own side rather than the opponent when nobody is picked', () => {
    const output = AngledFormationPitch({ players: [], squadName: 'Riverside FC', colour: 'green' });
    expect(texts(output)).toContain('Riverside FC · nobody picked yet');
  });

  it('mentions the opponent only once there is a lineup to compare against', () => {
    const output = AngledFormationPitch({ players: lineup, squadName: 'Riverside FC', colour: 'green' });
    expect(texts(output)).toContain('Riverside FC · the other squad has not shared theirs');
  });
});

describe('the flat one-side view (owner, 2026-09-30)', () => {
  it.each([false, true])('#352 renders two forwards and no defender without losing a marker (flat: %s)', flat => {
    const candidates = [
      { playerId: 'Gura', rating: 80, positions: ['fwd', 'mid'] as const },
      { playerId: 'Michel', rating: 80, positions: ['mid', 'fwd'] as const },
      { playerId: 'Tjay', rating: 80, positions: ['fwd'] as const },
    ];
    const shape = assignLineupSide(candidates, 'a');
    const players = shape.map(row => ({ ...lineup[0]!, id: row.playerId, displayName: row.playerId, team: row.team, lineupSlot: row.slot }));
    const output = AngledFormationPitch({ players, squadName: 'Preference fixture', colour: 'green', flat });
    expect(walk(output).filter(e => e.type === LineupMarkerContent)).toHaveLength(3);
    expect(new Set(placements(output).map(p => `${p.left}:${p.top}`)).size).toBe(3);
    expect(shape.filter(row => row.slot.position === 'fwd')).toHaveLength(2);
    expect(shape.some(row => row.slot.position === 'def')).toBe(false);
  });
  it('draws the top-down turf instead of the angled surface', () => {
    const flat = AngledFormationPitch({ players: lineup, squadName: 'Riverside FC', colour: 'green', flat: true });
    const flatTypes = walk(flat).map((element) => element.type);
    expect(flatTypes).toContain(FlatPitchSurface);
    expect(flatTypes).not.toContain(AngledPitchSurface);
    const angled = AngledFormationPitch({ players: lineup, squadName: 'Riverside FC', colour: 'green' });
    expect(walk(angled).map((element) => element.type)).toContain(AngledPitchSurface);
  });

  it('spreads the side across the whole pitch at one marker size, keeper nearest', () => {
    const output = AngledFormationPitch({ players: lineup, squadName: 'Riverside FC', colour: 'green', flat: true });
    const tops = placements(output).map((entry) => Number.parseFloat(entry.top));
    expect(tops[0]).toBeGreaterThan(80);
    expect(tops[3]).toBeLessThan(20);
    const scales = walk(output).filter((element) => element.type === LineupMarkerContent)
      .map((marker) => marker.props.scale as number);
    expect(new Set(scales).size).toBe(1);
    expect(scales[0]).toBe(DENSITY_FACTOR.roomy);
  });
});
