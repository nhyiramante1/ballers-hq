/**
 * Squad member search composition, owner 2026-10-10.
 *
 * The pure view-model pins the matching partitions. This screen proof pins the important wiring:
 * the Members view supplies the query to that model, keeps the authoritative full-squad summary,
 * keeps a matching blocked member marked, and explains a miss instead of drawing a blank list.
 */
import type { Squad, SquadMember } from '@campus-ball/shared/contract';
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
  return {
    router: staticRouter,
    useLocalSearchParams: useStaticRouteParams,
    usePathname: useStaticPathname,
    useFocusEffect: () => {},
  };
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
vi.mock('@/components/squad/squad-next-match', () => ({ SquadNextMatch: nothing }));
vi.mock('@/components/player/player-badge', () => ({ PlayerBadge: nothing }));

import SquadScreen from '@/app/(tabs)/squad';
import { renderStaticScreen, USE_INITIAL_SCREEN_STATE } from '@/test-support/screen-render';

const initial = USE_INITIAL_SCREEN_STATE;
const api = createMockApi();

async function squadAndMembers(): Promise<{ squad: Squad; members: SquadMember[] }> {
  const [squad] = await api.listMySquads();
  if (!squad) throw new Error('the mock viewer needs a squad');
  const source = (await api.listSquadMembers(squad.id)).slice(0, 3);
  if (source.length < 3) throw new Error('the mock squad needs three searchable members');
  const names = ['Ama Mensah', 'Zoë Boateng', 'Kofi Owusu'];
  const members = source.map((member, index) => ({
    ...member,
    player: { ...member.player, displayName: names[index]!, avatarUrl: null },
  }));
  return { squad: { ...squad, memberCount: 7 }, members };
}

function render(squad: Squad, members: SquadMember[], query: string, blockedIds: ReadonlySet<string> = new Set()) {
  return renderStaticScreen(SquadScreen, {
    api,
    pathname: '/squad',
    state: [
      { state: 'ready', ids: blockedIds },
      members, [], [squad], squad.id, initial,
      'members', initial, initial,
      false, initial, initial, initial,
      initial,
      query,
    ],
  });
}

describe('the Squad tab member search', () => {
  it('filters visible rows while keeping the full summary and blocked mark', async () => {
    const { squad, members } = await squadAndMembers();
    const match = members[1]!;
    const markup = render(squad, members, '  zoe  ', new Set([match.player.id]));

    expect(markup).toContain('aria-label="Search squad members"');
    expect(markup).toContain('aria-label="Clear member search"');
    expect(markup).toContain(`${squad.memberCount} members`);
    expect(markup).toContain('Zoë Boateng, blocked');
    expect(markup).not.toContain('Ama Mensah');
    expect(markup).not.toContain('Kofi Owusu');
  });

  it('explains a miss with the trimmed query and keeps the full summary', async () => {
    const { squad, members } = await squadAndMembers();
    const markup = render(squad, members, '  nobody  ');

    expect(markup).toContain('No members match “nobody”.');
    expect(markup).toContain(`${squad.memberCount} members`);
    for (const member of members) expect(markup).not.toContain(member.player.displayName);
  });
});
