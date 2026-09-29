/**
 * **The Squad tab's member total, proved at the screen — owner 2026-09-25.**
 *
 * Mandem FC's selector said *9 members* while the Members view said *8 players · 0 always show*.
 * The roster is privacy-filtered on the server (somebody who blocked the viewer, or a suspended
 * profile, never reaches it), so its length is who the viewer can see, not the squad's size. The
 * helper test in `player.test.ts` pins `squadSummary`; this pins that the screen actually hands it
 * `Squad.memberCount`, which is the half that was wrong.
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
// Only `load` touches the store, and a static render never runs it; the real module pulls in
// native storage that vitest cannot parse.
vi.mock('@/lib/selected-squad-store', () => ({ readSelectedSquad: vi.fn(), writeSelectedSquad: vi.fn() }));
// Neither renders here — the screen is loaded and the squad has no matches — and both pull in
// native animation or pitch modules that vitest cannot load.
vi.mock('@/components/ui/loading-ball', () => ({ CenteredLoadingScreen: nothing, LoadingBall: nothing }));
vi.mock('@/components/squad/squad-next-match', () => ({ SquadNextMatch: nothing }));
// The OG and manager marks are bundled images a static render cannot resolve; counts do not need them.
vi.mock('@/components/player/player-badge', () => ({ PlayerBadge: nothing }));

import SquadScreen from '@/app/(tabs)/squad';
import { renderStaticScreen, USE_INITIAL_SCREEN_STATE } from '@/test-support/screen-render';

const initial = USE_INITIAL_SCREEN_STATE;
const api = createMockApi();

/** Eight visible members, none yet "always", in a squad whose membership query says nine. */
async function mandem(): Promise<{ squad: Squad; members: SquadMember[] }> {
  const [first] = await api.listMySquads();
  if (!first) throw new Error('the mock viewer needs a squad');
  const roster = await api.listSquadMembers(first.id);
  const members = roster.slice(0, 8).map((member) => ({
    ...member,
    // Demo avatars are bundled images a static render cannot resolve; initials serve here.
    player: { ...member.player, badge: 'flaky' as const, avatarUrl: null },
  }));
  if (members.length < 6) throw new Error('the mock squad needs enough members to overflow the preview');
  return { squad: { ...first, memberCount: members.length + 1 }, members };
}

/**
 * State in declaration order: `useBlockedIds`'s set, then members, matches, mine, selectedId,
 * viewerId, view, showAllUpcoming, showAllRecent, loading, error, signedOut, refreshing.
 */
function seed(squad: Squad, members: SquadMember[], view: 'overview' | 'members') {
  return [
    initial,
    members, [], [squad], squad.id, initial,
    view, initial, initial,
    false, initial, initial, initial,
  ];
}

describe('the Squad tab member total', () => {
  it('counts the squad from its membership, not from the roster the viewer can see', async () => {
    const { squad, members } = await mandem();
    const markup = renderStaticScreen(SquadScreen, { api, pathname: '/squad', state: seed(squad, members, 'members') });

    expect(markup).toContain(`${squad.memberCount} members`);
    expect(markup).not.toContain(`${members.length} players`);
  });

  it('does not print "0 always show"', async () => {
    const { squad, members } = await mandem();
    const markup = renderStaticScreen(SquadScreen, { api, pathname: '/squad', state: seed(squad, members, 'members') });

    expect(markup).not.toContain('0 always show');
  });

  it('uses the same total on the overview preview', async () => {
    const { squad, members } = await mandem();
    const markup = renderStaticScreen(SquadScreen, { api, pathname: '/squad', state: seed(squad, members, 'overview') });

    expect(markup).toContain(`View all ${squad.memberCount}`);
    expect(markup).toContain(`${squad.memberCount} members in this squad`);
    expect(markup).toContain(`+${squad.memberCount - 5}`);
    expect(markup).not.toContain('0 players always show');
  });
});

describe('switching squads (owner, 2026-09-28)', () => {
  it('never draws the previous squad’s members under the new squad’s name', async () => {
    const { squad, members } = await mandem();
    // State as `seed`, plus `membersFor` (declared last) still naming the squad switched away from.
    const state = [...seed(squad, members, 'members'), 'the-previous-squad'];
    const markup = renderStaticScreen(SquadScreen, { api, pathname: '/squad', state });

    for (const member of members) expect(markup).not.toContain(member.player.displayName);
  });
});

