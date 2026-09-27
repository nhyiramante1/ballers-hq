/**
 * **A squad invite link, opened in the app — owner 2026-09-25, public squads only.** The screen's four
 * answers, rendered: join, already in, closed, sign in. The closed answer is the privacy rule: it must
 * say nothing about which squad the link was for, because a private or archived squad lands there too.
 */
import type { SquadSearchResult } from '@campus-ball/shared/contract';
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
vi.mock('expo-image', () => ({ Image: nothing }));
vi.mock('expo-symbols', () => ({ SymbolView: nothing }));
vi.mock('expo-blur', () => ({ BlurView: nothing }));
vi.mock('expo-router', async () => {
  const { staticRouter, useStaticRouteParams, useStaticPathname } = await import('@/test-support/screen-render');
  return { router: staticRouter, useLocalSearchParams: useStaticRouteParams, usePathname: useStaticPathname, useFocusEffect: () => {} };
});
vi.mock('@/hooks/use-match-api', async () => {
  const { useStaticMatchApi } = await import('@/test-support/screen-render');
  return { useMatchApi: useStaticMatchApi };
});
vi.mock('@/providers/experience-mode-provider', async () => {
  const { useStaticExperienceMode } = await import('@/test-support/screen-render');
  return { useExperienceMode: useStaticExperienceMode };
});
vi.mock('@/lib/selected-squad-store', () => ({ readSelectedSquad: vi.fn(), writeSelectedSquad: vi.fn() }));

import SquadLinkScreen from '@/app/s/[handle]';
import { renderStaticScreen } from '@/test-support/screen-render';

const api = createMockApi();
const squad = { id: 'squad-lakeshore', name: 'Lakeshore FC', handle: 'lakeshore-fc', crest: null, memberCount: 6 } as SquadSearchResult;

/** State in declaration order: state, squad, joined, pending, error. */
function render(state: string, found: SquadSearchResult | null, joined = false) {
  return renderStaticScreen(SquadLinkScreen, {
    api,
    pathname: '/s/lakeshore-fc',
    params: { handle: 'lakeshore-fc' },
    state: [state, found, joined, false, null],
  });
}

describe('opening a squad invite link', () => {
  it('offers to join a public squad the viewer is not in', () => {
    const markup = render('ready', squad);
    expect(markup).toContain('Join Lakeshore FC');
    expect(markup).toContain('6 members');
  });

  it('opens the squad instead when the viewer is already in it', () => {
    const markup = render('ready', squad, true);
    expect(markup).toContain('Open Lakeshore FC');
    expect(markup).not.toContain('Join Lakeshore FC');
  });

  it('says a closed link is closed without naming the squad it was for', () => {
    const markup = render('closed', null);
    expect(markup).toContain('This link isn&#x27;t open');
    expect(markup).not.toContain('Lakeshore');
    expect(markup).not.toContain('lakeshore-fc');
    expect(markup).toContain('Join or start a squad');
  });

  it('asks a signed-out viewer to sign in first', () => {
    expect(render('signedOut', null)).toContain('Sign in to join');
  });
});
