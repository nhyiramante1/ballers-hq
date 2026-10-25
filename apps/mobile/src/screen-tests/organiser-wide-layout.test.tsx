import type { CompetitionDetail, MatchDetail } from '@campus-ball/shared/contract';
import { createMockApi, createReviewFixtureState } from '@campus-ball/shared/mock';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

let wideWeb = false;
let fixtureMatches: MatchDetail[] = [];
vi.mock('@/components/referrals/recruiting-announcement', () => ({ RecruitingAnnouncement: () => null }));

vi.mock('@/hooks/use-wide-web-layout', () => ({ useWideWebLayout: () => wideWeb }));
vi.mock('@/hooks/use-matches', () => ({
  useMatches: () => ({ matches: fixtureMatches, loading: false, error: null, refresh: vi.fn() }),
}));

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  const { takeStaticScreenState } = await import('@/test-support/static-screen-state');
  const useState = ((initial: unknown) => {
    const next = takeStaticScreenState();
    return next.overridden ? [next.value, () => {}] : actual.useState(initial);
  }) as typeof actual.useState;
  return { ...actual, useState };
});

vi.mock('expo-symbols', () => ({ SymbolView: () => null }));
vi.mock('expo-router', async () => {
  const { staticRouter, useStaticRouteParams } = await import('@/test-support/screen-render');
  return { router: staticRouter, useFocusEffect: () => {}, useLocalSearchParams: useStaticRouteParams };
});
vi.mock('@/hooks/use-match-api', async () => {
  const { useStaticMatchApi } = await import('@/test-support/screen-render');
  return { useMatchApi: useStaticMatchApi };
});
vi.mock('@/providers/app-mode-provider', () => ({ useAppMode: () => ({ appMode: 'organizing' }) }));
vi.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({
    backgroundElement: '#fff', backgroundSelected: '#eee', background: '#fafafa',
    border: '#ddd', divider: '#ddd', primary: '#080', warning: '#b70', text: '#111',
  }),
}));

vi.mock('@/components/ui/screen', async () => {
  const React = await vi.importActual<typeof import('react')>('react');
  return {
    Screen: ({ children, wideContext }: { children?: ReactNode; wideContext?: ReactNode }) => React.createElement(
      'main',
      null,
      children,
      wideWeb && wideContext ? React.createElement('aside', null, wideContext) : null,
    ),
  };
});
vi.mock('@/components/ui/action-button', async () => {
  const React = await vi.importActual<typeof import('react')>('react');
  return { ActionButton: ({ label }: { label: string }) => React.createElement('button', null, label) };
});
vi.mock('@/components/ui/corner-action-button', async () => {
  const React = await vi.importActual<typeof import('react')>('react');
  return {
    CornerActionButton: ({ accessibleLabel }: { accessibleLabel: string }) =>
      React.createElement('button', { 'aria-label': accessibleLabel }, accessibleLabel),
  };
});
vi.mock('@/components/ui/how-it-works', () => ({ HowItWorks: () => null }));
vi.mock('@/components/ui/loading-ball', () => ({ LoadingBall: () => null, CenteredLoadingScreen: () => null }));
vi.mock('@/components/ui/first-visit-hint', () => ({ FirstVisitHint: () => null }));
vi.mock('@/components/ui/back-button', () => ({ BackButton: () => null }));
vi.mock('@/components/ui/match-row-compact', async () => {
  const React = await vi.importActual<typeof import('react')>('react');
  return {
    MatchRowCompact: ({ match }: { match: MatchDetail }) =>
      React.createElement('button', { 'aria-label': `Open ${match.id}` }, match.title ?? match.venue.name),
  };
});
vi.mock('@/components/organiser/format-card', async () => {
  const React = await vi.importActual<typeof import('react')>('react');
  return {
    FORMAT_ICONS: { league: {}, knockout: {}, single: {} },
    LeagueArt: () => null,
    KnockoutArt: () => null,
    FormatCard: ({ title, onPress }: { title: string; onPress?: () => void }) =>
      React.createElement(onPress ? 'button' : 'div', null, title),
  };
});
vi.mock('@/components/organiser/fixture-list', () => ({ FixtureRoundList: () => null }));
vi.mock('@/components/organiser/knockout-bracket', () => ({ KnockoutBracket: () => null }));
vi.mock('@/components/organiser/league-table', () => ({ LeagueTable: () => null }));

import CompetitionsTab from '@/app/(tabs)/competitions';
import CompetitionScreen from '@/app/competition/[id]';
import { FixturesHome } from '@/components/organiser/fixtures-home';
import { nextRoundToSchedule } from '@/view-models/competitions';
import { renderStaticScreen, USE_INITIAL_SCREEN_STATE } from '@/test-support/screen-render';

const api = createMockApi(createReviewFixtureState(new Date('2026-09-26T12:00:00.000Z')));
const initial = USE_INITIAL_SCREEN_STATE;

function occurrences(markup: string, text: string): number {
  return markup.split(text).length - 1;
}

afterEach(() => {
  wideWeb = false;
  fixtureMatches = [];
});

describe('organiser screens in the wide web shell', () => {
  it('moves Fixtures creation actions into one context rail', async () => {
    const [summary] = await api.listMatches();
    if (!summary) throw new Error('the demo needs a fixture');
    fixtureMatches = [await api.getMatch(summary.id)];
    wideWeb = true;

    const markup = renderStaticScreen(FixturesHome, { api });

    expect(markup).toContain('aria-label="Fixtures context"');
    expect(occurrences(markup, 'aria-label="Arrange a fixture"')).toBe(1);
    expect(occurrences(markup, 'aria-label="New competition"')).toBe(1);
  });

  it('keeps the existing Fixtures actions inline below the wide boundary', async () => {
    const [summary] = await api.listMatches();
    if (!summary) throw new Error('the demo needs a fixture');
    fixtureMatches = [await api.getMatch(summary.id)];

    const markup = renderStaticScreen(FixturesHome, { api });

    expect(markup).not.toContain('aria-label="Fixtures context"');
    expect(occurrences(markup, 'aria-label="Arrange a fixture"')).toBe(1);
  });

  it('moves New competition and Arrange into the Competitions context rail', async () => {
    const competitions = await api.listCompetitions();
    wideWeb = true;

    const markup = renderStaticScreen(CompetitionsTab, {
      api,
      state: [competitions, initial],
    });

    expect(markup).toContain('aria-label="Competitions context"');
    expect(occurrences(markup, 'aria-label="New competition"')).toBe(1);
    expect(occurrences(markup, '>New competition<')).toBe(1);
    expect(occurrences(markup, 'aria-label="Arrange a fixture"')).toBe(1);
  });

  it('moves a competition’s Schedule action into its context rail', async () => {
    const detail = await schedulableCompetition();
    wideWeb = true;

    const markup = renderCompetition(detail);
    const next = nextRoundToSchedule(detail)!;

    expect(markup).toContain('aria-label="Competition context"');
    expect(occurrences(markup, `aria-label="Schedule ${next.name}"`)).toBe(1);
    expect(occurrences(markup, `>Schedule ${next.name}<`)).toBe(2);
  });

  it('keeps a competition’s Schedule action inline below the wide boundary', async () => {
    const detail = await schedulableCompetition();

    const markup = renderCompetition(detail);
    const next = nextRoundToSchedule(detail)!;

    expect(markup).not.toContain('aria-label="Competition context"');
    expect(occurrences(markup, `>Schedule ${next.name}<`)).toBe(1);
  });
});

function renderCompetition(detail: CompetitionDetail): string {
  return renderStaticScreen(CompetitionScreen, {
    api,
    params: { id: detail.competition.id },
    state: [detail, initial, initial, initial],
  });
}

async function schedulableCompetition(): Promise<CompetitionDetail> {
  const rows = await api.listCompetitions();
  const league = rows.find((row) => row.format === 'league');
  if (!league) throw new Error('the demo needs a league');
  const detail = await api.getCompetition(league.id);
  const ready: CompetitionDetail = {
    ...detail,
    competition: {
      ...detail.competition,
      status: 'scheduled',
      entries: detail.competition.entries.map((entry) => ({ ...entry, status: 'accepted' as const })),
    },
    fixtures: [],
  };
  if (!nextRoundToSchedule(ready)) throw new Error('the fixture must make its league schedulable');
  return ready;
}
