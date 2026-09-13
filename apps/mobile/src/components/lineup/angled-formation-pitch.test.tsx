import type { MatchPlayer } from '@campus-ball/shared/contract';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';

import { AngledFormationPitch } from './angled-formation-pitch';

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
    const output = AngledFormationPitch({ players: lineup, squadName: 'Riverside FC' });
    const tops = placements(output).map((entry) => Number.parseFloat(entry.top));
    expect(tops[0]).toBeGreaterThan(tops[3]!);
    for (let index = 1; index < tops.length; index += 1) {
      expect(tops[index - 1]! - tops[index]!).toBeGreaterThan(12);
    }
  });

  it('draws the far players smaller than the near ones', () => {
    const output = AngledFormationPitch({ players: lineup, squadName: 'Riverside FC' });
    const scales = placements(output).map(
      (entry) => entry.transform.find((step) => 'scale' in step)?.scale ?? 0,
    );
    expect(scales[0]).toBeGreaterThan(scales[3]!);
  });

  it('names the line rather than the ordinal, which repeats across lines', () => {
    const output = AngledFormationPitch({ players: lineup, squadName: 'Riverside FC' });
    const labels = texts(output);
    expect(labels).toContain('GK');
    expect(labels).toContain('FWD');
    expect(labels).not.toContain('1');
  });

  it('says whose lineup this is and that the other squad is missing', () => {
    const output = AngledFormationPitch({ players: lineup, squadName: 'Riverside FC' });
    expect(texts(output)).toContain('Riverside FC · the other squad has not shared theirs');
  });
});
