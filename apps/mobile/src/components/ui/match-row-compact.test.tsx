import type { MatchDetail, MatchResult } from '@campus-ball/shared/contract';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

/** `expo-image` reads `__DEV__` at module load, which vitest does not define — the CN-15 wall. */
vi.mock('expo-image', () => ({ Image: 'img' }));

/**
 * The row reads the palette through a hook, and this calls it as a plain function to inspect its
 * composition. The real palette is irrelevant to what is asserted here: which labels appear, and
 * how many times.
 */
vi.mock('@/hooks/use-theme', async () => {
  const { Colors } = await import('@/constants/theme');
  return { useTheme: () => Colors.dark };
});

import { SquadCrestMark } from '@/components/squad/squad-crest';
import { MatchRowCompact } from './match-row-compact';

type TestElement = ReactElement<Record<string, unknown> & { children?: unknown }>;

function walk(node: unknown): TestElement[] {
  if (node === null || node === undefined || typeof node === 'boolean') return [];
  if (Array.isArray(node)) return node.flatMap(walk);
  if (typeof node !== 'object') return [];
  const element = node as TestElement;
  return [element, ...walk(element.props?.children)];
}

/**
 * **Expands nested function components, because the first version of this test could not see the
 * defect it was written for.** `SquadSide` draws a name *inside itself*, so a walker that stops at
 * element boundaries counted one "Riverside FC" while the screen drew two — the assertion passed
 * with the bug present. Components that use hooks cannot be called here and are left as leaves.
 */
function expand(node: unknown, depth = 0): TestElement[] {
  if (depth > 6) return [];
  return walk(node).flatMap((element) => {
    if (typeof element.type !== 'function') return [element];
    try {
      const rendered = (element.type as (props: unknown) => unknown)(element.props);
      // The rendering *replaces* the element. Keeping both counted every string twice, which
      // would have hidden a genuine duplicate behind an artefact of this walker.
      return expand(rendered, depth + 1);
    } catch {
      return [element];
    }
  });
}

/** Every string the row renders, with interpolated sentences joined back together. */
function texts(node: unknown): string[] {
  return expand(node)
    .map((element) => element.props?.children)
    .map((child) =>
      typeof child === 'string'
        ? child
        : Array.isArray(child) && child.every((part) => typeof part === 'string' || typeof part === 'number')
          ? child.join('')
          : null,
    )
    .filter((child): child is string => child !== null);
}

const squadMatch = {
  id: 'm1',
  slug: 'm1',
  status: 'filling',
  kickoffAt: '2026-09-20T10:00:00.000Z',
  venue: { name: 'Phi Chi Field' },
  squad: { id: 'home', name: 'Riverside FC', crest: null, timezone: 'UTC' },
  awaySquad: { id: 'away', name: 'Knollcrest United', crest: null, timezone: 'UTC' },
  counts: { confirmed: 8 },
  viewer: { rsvp: 'in' },
  players: [],
  roles: [],
  ratingReceived: null,
  lineup: { revision: 0, generatedAt: null, updatedAt: null, isStale: false, teamColours: { a: 'green', b: 'white' } },
} as unknown as MatchDetail;

describe('MatchRowCompact', () => {
  /**
   * Codex Third's P2: the row reached for a component that draws crest *and* name, so a squad
   * match read "Riverside FC · Riverside FC vs Knollcrest United" — the same label twice, in the
   * one place on the screen with no width to spare.
   */
  it('says each squad name exactly once', () => {
    const output = MatchRowCompact({ match: squadMatch, onPress: () => {} });
    const mentions = texts(output).filter((text) => text.includes('Riverside FC'));
    expect(mentions.join(' ').match(/Riverside FC/g) ?? []).toHaveLength(1);
  });

  /** Walk-through, 2026-09-15: a squad match carries both crests, home first. */
  it('carries both squads crests, the calling squad first', () => {
    const output = MatchRowCompact({ match: squadMatch, onPress: () => {} });
    // `walk`, not `expand`: this asks which component the row composes, not what it draws.
    const crests = walk(output).filter((element) => element.type === SquadCrestMark);
    expect(crests.map((crest) => crest.props.name)).toEqual(['Riverside FC', squadMatch.awaySquad!.name]);
  });

  it('shows a final scoreline but never a pending claim', () => {
    const result: MatchResult = {
      status: 'pending',
      reportClosesAt: '2026-09-20T12:00:00.000Z', revision: 1,
      outcome: 'home_win', forfeitedSide: null, homeScore: 5, awayScore: 1,
      reportedAt: '2026-09-20T12:00:00.000Z', challengeClosesAt: '2026-09-23T12:00:00.000Z',
      disputeWindowOpen: false, disputedBySide: null, forfeitSuggestedFor: [],
    };
    const final = MatchRowCompact({
      match: { ...squadMatch, result: { ...result, status: 'final' } } as MatchDetail,
      onPress: () => {},
    });
    expect(texts(final)).toContain('Riverside FC 5-1 Knollcrest United');

    const pending = MatchRowCompact({
      match: { ...squadMatch, result: { ...result, status: 'pending' } } as MatchDetail,
      onPress: () => {},
    });
    expect(texts(pending)).not.toContain('Riverside FC 5-1 Knollcrest United');
  });
});
