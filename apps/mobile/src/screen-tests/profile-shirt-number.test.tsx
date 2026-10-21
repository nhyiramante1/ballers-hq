import { createElement, type ReactNode } from 'react';
import { createMockApi } from '@campus-ball/shared/mock';
import { describe, expect, it, vi } from 'vitest';

const { layout, nothing } = vi.hoisted(() => ({
  layout: { wide: false },
  nothing: () => null,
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

vi.mock('expo-router', async () => {
  const { staticRouter } = await import('@/test-support/screen-render');
  return { router: staticRouter, useFocusEffect: () => {} };
});
vi.mock('expo-symbols', () => ({ SymbolView: nothing }));
vi.mock('@/hooks/use-match-api', async () => {
  const { useStaticMatchApi } = await import('@/test-support/screen-render');
  return { useMatchApi: useStaticMatchApi };
});
vi.mock('@/providers/app-mode-provider', () => ({
  useAppMode: () => ({ appMode: 'playing', setAppMode: vi.fn() }),
}));
vi.mock('@/hooks/use-wide-web-layout', () => ({ useWideWebLayout: () => layout.wide }));
vi.mock('@/app/account', () => ({ default: nothing }));
vi.mock('@/components/player/jersey-card', () => ({
  JerseyCard: ({ player }: { player: { displayName: string } }) => createElement('span', null, `${player.displayName} shirt`),
}));
vi.mock('@/components/player/rating-crest', () => ({ RatingCrest: nothing }));
vi.mock('@/components/player/stat-tile', () => ({ StatTile: nothing }));
vi.mock('@/components/ui/first-visit-hint', () => ({ FirstVisitHint: nothing }));
vi.mock('@/components/ui/action-button', () => ({
  ActionButton: ({ label }: { label: string }) => createElement('span', null, label),
}));
vi.mock('@/components/ui/loading-ball', () => ({ CenteredLoadingScreen: nothing }));
vi.mock('@/components/ui/reliability-badge', () => ({
  ReliabilityBadge: () => createElement('span', null, 'Reliability mark'),
}));
vi.mock('@/components/ui/screen', () => ({
  Screen: ({ children, wideContext, leadingControl }: { children: ReactNode; wideContext?: ReactNode; leadingControl?: ReactNode }) => (
    createElement('div', null, leadingControl, children, layout.wide ? wideContext : null)
  ),
}));

import ProfileTab from '@/app/(tabs)/profile';
import { renderStaticScreen, USE_INITIAL_SCREEN_STATE } from '@/test-support/screen-render';

const api = createMockApi();
const initial = USE_INITIAL_SCREEN_STATE;

function state(player: Awaited<ReturnType<typeof api.me>>) {
  return [player, false, initial, initial, initial];
}

describe('the own shirt-number prompt', () => {
  it('makes a numberless own shirt the Account entry point', async () => {
    layout.wide = false;
    const player = { ...await api.me(), jerseyNo: null };
    const markup = renderStaticScreen(ProfileTab, { api, pathname: '/profile', state: state(player) });

    expect(markup).toContain('aria-label="Pick your shirt number"');
    expect(markup).toContain(`${player.displayName} shirt`);
    expect(markup).toContain('Found a bug or have an idea? Tell us.');
    expect(markup.indexOf('profile-feedback')).toBeLessThan(markup.indexOf(`${player.displayName} shirt`));
  });

  it('stops presenting the shirt as an action once a number is set', async () => {
    layout.wide = false;
    const player = { ...await api.me(), jerseyNo: 10 };
    const markup = renderStaticScreen(ProfileTab, { api, pathname: '/profile', state: state(player) });

    expect(markup).not.toContain('aria-label="Pick your shirt number"');
    expect(markup).toContain(`${player.displayName} shirt`);
  });
});

describe('the wide Profile rail', () => {
  it('moves Account and reliability into one desktop context without changing narrow web', async () => {
    const player = {
      ...await api.me(),
      appMode: 'playing' as const,
      canOrganize: true,
      badge: 'always' as const,
    };

    layout.wide = false;
    const narrow = renderStaticScreen(ProfileTab, { api, pathname: '/profile', state: state(player) });
    expect(narrow).not.toContain('aria-label="Profile context"');
    expect(narrow).toContain('>Account<');
    expect(narrow).toContain('Reliability mark');

    layout.wide = true;
    const wide = renderStaticScreen(ProfileTab, { api, pathname: '/profile', state: state(player) });
    expect(wide).toContain('aria-label="Profile context"');
    expect(wide).toContain('Send feedback');
    expect(wide.match(/data-testid="profile-feedback"/g)).toHaveLength(1);
    expect(wide.indexOf('profile-feedback')).toBeLessThan(wide.indexOf(`${player.displayName} shirt`));
    expect(wide).toContain('Show me around');
    expect(wide).toContain('Switch to organising');
    expect(wide.match(/>Account</g)).toHaveLength(1);
    expect(wide.match(/Reliability mark/g)).toHaveLength(1);
  });
});
