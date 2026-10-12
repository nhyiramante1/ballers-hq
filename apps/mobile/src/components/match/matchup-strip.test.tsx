import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

/** `expo-image` reads `__DEV__` at module load, which vitest does not define — the CN-15 wall. */
vi.mock('expo-image', () => ({ Image: 'img' }));

import { SquadCrestMark } from '@/components/squad/squad-crest';
import { MatchupStrip, SquadSide } from './matchup-strip';

type TestElement = ReactElement<Record<string, unknown> & { children?: unknown }>;

function walk(node: unknown): TestElement[] {
  if (node === null || node === undefined || typeof node === 'boolean') return [];
  if (Array.isArray(node)) return node.flatMap(walk);
  if (typeof node !== 'object') return [];
  const element = node as TestElement;
  return [element, ...walk(element.props?.children)];
}

function labels(node: unknown): string[] {
  return walk(node)
    .map((element) => element.props?.accessibilityLabel)
    .filter((label): label is string => typeof label === 'string');
}

/** `MatchupStrip` composes `SquadSide`, so the sides are elements — assert on their props. */
function sides(node: unknown) {
  return walk(node).filter((element) => element.type === SquadSide);
}

const HOME = { name: 'Riverside FC', crest: null };
const AWAY = { name: 'Knollcrest United', crest: null };

describe('MatchupStrip', () => {
  it('renders the off-app label without an away crest or own-side mark', () => {
    const output = MatchupStrip({ home: HOME, away: null, opponentName: 'Northside FC', viewerSide: 'home' });
    expect(sides(output)).toHaveLength(1);
    expect(labels(output)).toContain('Riverside FC versus Northside FC');
    expect(labels(output)).toContain('Northside FC, not on the app');
    expect(sides(output)[0]?.props.isViewers).toBe(true);
    const otherChair = MatchupStrip({ home: HOME, away: null, opponentName: 'Northside FC', viewerSide: 'away' });
    expect(sides(otherChair).map(side => side.props.isViewers)).toEqual([false]);
    expect(labels(otherChair)).toContain('Northside FC, not on the app');
  });
  it('shows both squads in a squad match', () => {
    const output = MatchupStrip({ home: HOME, away: AWAY, viewerSide: 'home' });
    expect(sides(output).map((side) => (side.props.squad as { name: string }).name))
      .toEqual(['Riverside FC', 'Knollcrest United']);
    expect(labels(output)).toContain('Riverside FC versus Knollcrest United');
  });

  /** The owner's point about home-only matches: the screen said where, and never who. */
  it('shows one squad when there is no opponent', () => {
    const output = MatchupStrip({ home: HOME, away: null, viewerSide: 'home' });
    expect(sides(output)).toHaveLength(1);
    expect(labels(output)).toContain('Riverside FC');
  });

  /**
   * The whole reason this exists: a caption reading "You are Riverside FC" did not answer the
   * owner's "what team am I on".
   */
  it('marks the viewer own squad, and only that one', () => {
    expect(sides(MatchupStrip({ home: HOME, away: AWAY, viewerSide: 'home' }))
      .map((side) => side.props.isViewers)).toEqual([true, false]);
    expect(sides(MatchupStrip({ home: HOME, away: AWAY, viewerSide: 'away' }))
      .map((side) => side.props.isViewers)).toEqual([false, true]);
  });

  it('marks neither squad for somebody on neither', () => {
    const output = MatchupStrip({ home: HOME, away: AWAY, viewerSide: 'onlooker' });
    expect(sides(output).map((side) => side.props.isViewers)).toEqual([false, false]);
  });
});

describe('SquadSide', () => {
  it('draws the crest, and the pitch own "you" mark when it is your squad', () => {
    const mine = SquadSide({ squad: HOME, isViewers: true });
    expect(walk(mine).filter((element) => element.type === SquadCrestMark)).toHaveLength(1);
    expect(labels(mine)).toContain('Your squad');

    expect(labels(SquadSide({ squad: AWAY, isViewers: false }))).not.toContain('Your squad');
  });

  it('keeps the own-squad mark on the crest edge away from the squad name', () => {
    const mine = SquadSide({ squad: HOME, isViewers: true });
    const marker = walk(mine).find((element) => element.props.accessibilityLabel === 'Your squad');

    expect(marker?.props.style).toEqual(expect.arrayContaining([
      expect.objectContaining({ left: -4 }),
    ]));
    expect(marker?.props.style).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ right: expect.any(Number) }),
    ]));
  });
});
