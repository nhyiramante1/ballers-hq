/**
 * Squad member search composition, owner 2026-10-10.
 *
 * The pure view-model pins the matching partitions. This screen proof pins the important wiring:
 * the Members view supplies the query to that model, keeps the authoritative full-squad summary,
 * keeps a matching blocked member marked, and explains a miss instead of drawing a blank list.
 */
import { matchSummarySchema, type MatchDetail, type MatchSummary, type Squad, type SquadMember } from '@campus-ball/shared/contract';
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

function render(
  squad: Squad,
  members: SquadMember[],
  query: string,
  blockedIds: ReadonlySet<string> = new Set(),
  matches: MatchSummary[] = [],
  viewerId: string | null = null,
  details: ReadonlyMap<string, MatchDetail> = new Map(),
) {
  return renderStaticScreen(SquadScreen, {
    api,
    pathname: '/squad',
    state: [
      { state: 'ready', ids: blockedIds },
      members, matches, [squad], squad.id, viewerId,
      'members', initial, initial,
      false, initial, initial, initial,
      initial,
      query,
      initial, initial, initial,
      details,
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

  it('offers Ping only for unanswered members when the viewer controls the next match side', async () => {
    const { squad, members } = await squadAndMembers();
    const summary = (await api.listMatches()).find((match) => match.squad.id === squad.id);
    if (!summary) throw new Error('the mock squad needs an upcoming match');
    const source = await api.getMatch(summary.id);
    const rosterEntry = source.players[0];
    if (!rosterEntry) throw new Error('the mock match needs one roster row');
    const match: MatchDetail = {
      ...source,
      status: 'filling',
      players: [{ ...rosterEntry, userId: members[0]!.player.id }],
      viewer: {
        ...source.viewer,
        canPingSquadMember: true,
        remindSquadId: squad.id,
      },
    };

    const summaries = [matchSummarySchema.parse(match)];
    const markup = render(squad, members, '', new Set(), summaries, 'viewer-id', new Map([[match.id, match]]));

    expect(markup.match(/aria-label="Ping"/g)).toHaveLength(2);
    const missing = render(squad, members, '', new Set(), summaries, 'viewer-id');
    expect(missing).not.toContain('aria-label="Ping"');
    const other = { ...match, id: 'another-match', players: [] };
    const mismatched = render(squad, members, '', new Set(), summaries, 'viewer-id', new Map([[other.id, other]]));
    expect(mismatched).not.toContain('aria-label="Ping"');
  });
});
