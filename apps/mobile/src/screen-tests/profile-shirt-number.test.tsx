import { createElement } from 'react';
import { createMockApi } from '@campus-ball/shared/mock';
import { describe, expect, it, vi } from 'vitest';

const { nothing } = vi.hoisted(() => ({ nothing: () => null }));

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  const { takeStaticScreenState } = await import('@/test-support/static-screen-state');
  const useState = ((initial: unknown) => {
    const next = takeStaticScreenState();
    return next.overridden ? [next.value, () => {}] : actual.useState(initial);
  }) as typeof actual.useState;
  return { ...actual, useState };
});

vi.mock('expo-router', async () => {
  const { staticRouter } = await import('@/test-support/screen-render');
  return { router: staticRouter, useFocusEffect: () => {} };
});
vi.mock('expo-symbols', () => ({ SymbolView: nothing }));
vi.mock('@/hooks/use-match-api', async () => {
  const { useStaticMatchApi } = await import('@/test-support/screen-render');
  return { useMatchApi: useStaticMatchApi };
});
vi.mock('@/providers/app-mode-provider', () => ({ useAppMode: () => ({ appMode: 'playing' }) }));
vi.mock('@/app/account', () => ({ default: nothing }));
vi.mock('@/components/player/jersey-card', () => ({
  JerseyCard: ({ player }: { player: { displayName: string } }) => createElement('span', null, `${player.displayName} shirt`),
}));
vi.mock('@/components/player/rating-crest', () => ({ RatingCrest: nothing }));
vi.mock('@/components/player/stat-tile', () => ({ StatTile: nothing }));
vi.mock('@/components/ui/first-visit-hint', () => ({ FirstVisitHint: nothing }));
vi.mock('@/components/ui/action-button', () => ({ ActionButton: nothing }));
vi.mock('@/components/ui/loading-ball', () => ({ CenteredLoadingScreen: nothing }));
vi.mock('@/components/ui/reliability-badge', () => ({ ReliabilityBadge: nothing }));
vi.mock('@/components/ui/screen', () => ({ Screen: ({ children }: { children: unknown }) => children }));

import ProfileTab from '@/app/(tabs)/profile';
import { renderStaticScreen, USE_INITIAL_SCREEN_STATE } from '@/test-support/screen-render';

const api = createMockApi();
const initial = USE_INITIAL_SCREEN_STATE;

function state(player: Awaited<ReturnType<typeof api.me>>) {
  return [player, false, initial, initial, initial];
}

describe('the own shirt-number prompt', () => {
  it('makes a numberless own shirt the Account entry point', async () => {
    const player = { ...await api.me(), jerseyNo: null };
    const markup = renderStaticScreen(ProfileTab, { api, pathname: '/profile', state: state(player) });

    expect(markup).toContain('aria-label="Pick your shirt number"');
    expect(markup).toContain(`${player.displayName} shirt`);
  });

  it('stops presenting the shirt as an action once a number is set', async () => {
    const player = { ...await api.me(), jerseyNo: 10 };
    const markup = renderStaticScreen(ProfileTab, { api, pathname: '/profile', state: state(player) });

    expect(markup).not.toContain('aria-label="Pick your shirt number"');
    expect(markup).toContain(`${player.displayName} shirt`);
  });
});
