import type { CompetitionFixture, KnockoutRound } from '@campus-ball/shared/contract';
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  return { ...actual, useState: (value: unknown) => [value, vi.fn()] };
});
vi.mock('react-native', () => ({
  Platform: { select: (options: { default?: unknown }) => options.default },
  Pressable: 'pressable',
  ScrollView: 'scroll-view',
  View: 'view',
  StyleSheet: { create: (styles: unknown) => styles, hairlineWidth: 1 },
}));
vi.mock('@/components/themed-text', () => ({ ThemedText: 'themed-text' }));
vi.mock('@/components/ui/action-button', () => ({ ActionButton: 'action-button' }));
vi.mock('@/components/squad/squad-crest', () => ({ SquadCrestMark: 'squad-crest-mark' }));
vi.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({
    backgroundElement: '#111', border: '#333', divider: '#444', primary: '#0f0', warning: '#fa0',
  }),
}));

import { KnockoutTieCard } from './knockout-bracket';

function flatten(node: ReactNode): ReactElement[] {
  if (Array.isArray(node)) return node.flatMap(flatten);
  if (!isValidElement(node)) return [];
  return [node, ...flatten((node.props as { children?: ReactNode }).children)];
}

const tie: KnockoutRound['ties'][number] = {
  home: { squadId: 'home', squadName: 'Ada United', seed: 1 },
  away: { squadId: 'away', squadName: 'Creston Rovers', seed: 2 },
  matchId: 'match-1',
  winnerSquadId: null,
};

const fixture: CompetitionFixture = {
  matchId: 'match-1',
  slug: 'ada-united-v-creston-rovers',
  round: 2,
  homeSquadId: 'home',
  awaySquadId: 'away',
  kickoffAt: '2026-09-28T18:00:00.000Z',
  venueName: 'Test Pitch',
  result: null,
  counted: false,
  tiebreakWinnerSquadId: null,
};

describe('knockout tie match link', () => {
  it('opens the normal match route through the supplied match id', () => {
    const onOpenMatch = vi.fn();
    const rendered = KnockoutTieCard({
      tie,
      firstRound: false,
      fixture,
      canRecordWinner: true,
      pending: false,
      onOpenMatch,
      onRecordWinner: vi.fn(),
    });
    const link = flatten(rendered).find((element) => element.type === 'pressable');

    expect(link?.props).toMatchObject({
      accessibilityRole: 'button',
      accessibilityLabel: 'Open Ada United against Creston Rovers',
      disabled: false,
    });
    (link?.props as { onPress: () => void }).onPress();
    expect(onOpenMatch).toHaveBeenCalledWith('match-1');
  });

  it('does not expose a match action before the tie has a fixture', () => {
    const onOpenMatch = vi.fn();
    const rendered = KnockoutTieCard({
      tie: { ...tie, matchId: null },
      firstRound: false,
      fixture: null,
      canRecordWinner: true,
      pending: false,
      onOpenMatch,
      onRecordWinner: vi.fn(),
    });
    const link = flatten(rendered).find((element) => element.type === 'pressable');

    expect(link?.props).toMatchObject({ accessible: false, disabled: true });
    (link?.props as { onPress: () => void }).onPress();
    expect(onOpenMatch).not.toHaveBeenCalled();
  });
});
