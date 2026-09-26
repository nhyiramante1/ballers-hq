/**
 * **Sharing a squad invite link from the Invite screen — owner 2026-09-25, public squads only.** A public,
 * active squad offers the link; a private one says why not and where that is decided; an archived one
 * offers neither, because it takes no new members.
 */
import type { Squad } from '@campus-ball/shared/contract';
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
vi.mock('@/components/ui/loading-ball', () => ({ CenteredLoadingScreen: nothing, LoadingBall: nothing }));

import InviteToSquadScreen from '@/app/squad/invite';
import { renderStaticScreen, USE_INITIAL_SCREEN_STATE } from '@/test-support/screen-render';

const api = createMockApi();
const initial = USE_INITIAL_SCREEN_STATE;

async function squad(patch: Partial<Squad>): Promise<Squad> {
  const [first] = await api.listMySquads();
  if (!first) throw new Error('the mock viewer needs a squad');
  return { ...first, ...patch };
}

/**
 * State in declaration order: `useBlockedIds`'s set, then squad, members, pendingInvitations, query,
 * results, searched, searching, pending, notice, error, loading, sharing, fallbackUrl.
 */
function render(selected: Squad) {
  return renderStaticScreen(InviteToSquadScreen, {
    api,
    pathname: '/squad/invite',
    state: [initial, selected, [], [], '', [], false, false, false, null, null, false, false, null],
  });
}

describe('the Invite screen invite link', () => {
  it('offers a link for a public squad', async () => {
    const markup = render(await squad({ visibility: 'public', isArchived: false }));
    expect(markup).toContain('Share invite link');
    expect(markup).not.toContain('Private squads are invite only');
  });

  it('explains there is no link for a private squad, and where that is decided', async () => {
    const markup = render(await squad({ visibility: 'private', isArchived: false }));
    expect(markup).not.toContain('Share invite link');
    expect(markup).toContain('Private squads are invite only');
    expect(markup).toContain('Manage');
  });

  it('offers neither for an archived squad', async () => {
    const markup = render(await squad({ visibility: 'public', isArchived: true }));
    expect(markup).not.toContain('Share invite link');
    expect(markup).not.toContain('Private squads are invite only');
  });
});
