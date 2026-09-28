import type { CompetitionFixture, KnockoutRound, SquadCrestChoice } from '@campus-ball/shared/contract';
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const crestMark = vi.hoisted(() => vi.fn((_props: {
  name: string;
  crest: SquadCrestChoice;
  size: number;
}) => null));

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  return { ...actual, useState: (value: unknown) => [value, vi.fn()] };
});
vi.mock('react-native', async () => {
  const React = await vi.importActual<typeof import('react')>('react');
  type StubProps = { children?: ReactNode | ((state: { pressed: boolean }) => ReactNode) };
  const View = ({ children }: StubProps) => React.createElement('div', null, children as ReactNode);
  const Pressable = ({ children }: StubProps) => React.createElement(
    'button',
    null,
    typeof children === 'function' ? children({ pressed: false }) : children,
  );
  return {
    Platform: { select: (options: { default?: unknown }) => options.default },
    Pressable,
    ScrollView: View,
    View,
    StyleSheet: { create: (styles: unknown) => styles, hairlineWidth: 1 },
  };
});
vi.mock('@/components/themed-text', async () => {
  const React = await vi.importActual<typeof import('react')>('react');
  return {
    ThemedText: ({ children, numberOfLines, adjustsFontSizeToFit, minimumFontScale }: {
      children?: ReactNode;
      numberOfLines?: number;
      adjustsFontSizeToFit?: boolean;
      minimumFontScale?: number;
    }) => React.createElement('span', {
      'data-lines': numberOfLines,
      'data-adjusts': adjustsFontSizeToFit,
      'data-minimum-scale': minimumFontScale,
    }, children),
  };
});
vi.mock('@/components/ui/action-button', async () => {
  const React = await vi.importActual<typeof import('react')>('react');
  return { ActionButton: ({ label }: { label: string }) => React.createElement('button', null, label) };
});
vi.mock('@/components/squad/squad-crest', () => ({ SquadCrestMark: crestMark }));
vi.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({
    backgroundElement: '#111', border: '#333', divider: '#444', primary: '#0f0', warning: '#fa0',
  }),
}));

import { KnockoutBracket, KnockoutTieCard } from './knockout-bracket';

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
    const link = flatten(rendered).find((element) =>
      (element.props as { accessibilityRole?: string }).accessibilityRole === 'button');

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
    const link = flatten(rendered).find((element) => {
      const props = element.props as { disabled?: boolean; onPress?: unknown };
      return props.disabled === true && typeof props.onPress === 'function';
    });

    expect(link?.props).toMatchObject({ accessible: false, disabled: true });
    (link?.props as { onPress: () => void }).onPress();
    expect(onOpenMatch).not.toHaveBeenCalled();
  });
});

describe('knockout tie crests', () => {
  it('renders a 16 px real crest and omits an initials fallback for a crestless side', () => {
    const crest = { id: 'lion', primary: 'crimson', secondary: 'gold' } as const;
    const crestFor = vi.fn((squadId: string) => squadId === 'home' ? crest : null);
    crestMark.mockClear();

    renderToStaticMarkup(
      <KnockoutBracket
        rounds={[{ round: 2, name: 'Semi-finals', ties: [tie] }]}
        fixtures={[fixture]}
        canRecordWinner
        pendingMatchId={null}
        crestFor={crestFor}
        onOpenMatch={vi.fn()}
        onRecordWinner={vi.fn()}
      />,
    );

    expect(crestFor).toHaveBeenCalledTimes(2);
    expect(crestFor).toHaveBeenNthCalledWith(1, 'home');
    expect(crestFor).toHaveBeenNthCalledWith(2, 'away');
    expect(crestMark).toHaveBeenCalledTimes(1);
    expect(crestMark.mock.calls[0]?.[0]).toEqual({ name: 'Ada United', crest, size: 16 });
  });

  it('gives both sides the same two-line font-fitting boundary', () => {
    const markup = renderToStaticMarkup(
      <KnockoutTieCard
        tie={{
          ...tie,
          home: { ...tie.home!, squadName: 'Riverside FC' },
          away: { ...tie.away!, squadName: 'Knollcrest United' },
        }}
        firstRound={false}
        fixture={fixture}
        canRecordWinner
        pending={false}
        onOpenMatch={vi.fn()}
        onRecordWinner={vi.fn()}
      />,
    );

    expect(markup).toContain(
      '<span data-lines="2" data-adjusts="true" data-minimum-scale="0.78">Riverside FC</span>',
    );
    expect(markup).toContain(
      '<span data-lines="2" data-adjusts="true" data-minimum-scale="0.78">Knollcrest United</span>',
    );
  });
});
