/**
 * **The view toggle must be reversible on the real screen — Codex New's P2.**
 *
 * The first toggle showed only while both squads were effectively visible. The server folds the
 * reader's own preference into those flags, so choosing "only ours" hid the opponent's side even
 * when they shared — and the control disappeared with it. A one-way switch.
 *
 * The predicate now reads the opponent's sharing permission. **This proves the screen consumes it**:
 * it renders the match screen, presses the control, feeds the server's actual resolved projection
 * back in, and presses again. Testing the predicate alone could not see the screen stop asking it.
 *
 * Lives outside `src/app/` because Expo Router bundles every file under it.
 */
import type { MatchDetail } from '@campus-ball/shared/contract';
import { createMockApi, createReviewFixtureState, FIXTURE_ANCHOR } from '@campus-ball/shared/mock';
import { resolveSquadLineupView } from '@campus-ball/shared/squad';
import type { ComponentProps, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

const seams = vi.hoisted(() => ({
  buttons: [] as Record<string, unknown>[],
  layout: [] as string[],
  sections: [] as string[],
  match: null as unknown,
  setLineupView: null as unknown as ReturnType<typeof import('vitest')['vi']['fn']>,
  remindSquad: vi.fn(),
  wideWeb: false,
  screenProps: null as null | Record<string, unknown>,
  statusPills: 0,
  rsvpControls: 0,
  rsvpProps: null as ComponentProps<typeof import('@/components/match/rsvp-control')['RsvpControl']> | null,
  setRsvp: vi.fn(),
  stateUpdates: [] as unknown[],
  roleRows: 0,
  shareControls: 0,
}));

const { passThrough, nothing } = vi.hoisted(() => ({
  passThrough: ({ children }: { children?: unknown }) => children ?? null,
  nothing: () => null,
}));

vi.mock('react', async importOriginal => {
  const actual = await importOriginal<typeof import('react')>();
  const { takeStaticScreenState } = await import('@/test-support/static-screen-state');
  const useState = ((initial: unknown) => {
    const next = takeStaticScreenState();
    return next.overridden ? [next.value, (value: unknown) => { seams.stateUpdates.push(value); }] : actual.useState(initial);
  }) as typeof actual.useState;
  return { ...actual, useState };
});

vi.mock('expo-image', () => ({ Image: () => null }));
vi.mock('@/components/ui/loading-ball', () => ({
  LoadingBall: ({ label }: { label: string }) => label,
  CenteredLoadingScreen: ({ label }: { label: string }) => label,
}));
vi.mock('expo-symbols', () => ({ SymbolView: () => null }));
vi.mock('expo-router', () => ({
  router: { push: vi.fn(), replace: vi.fn(), back: vi.fn() },
  useLocalSearchParams: () => ({ id: 'match' }),
  useFocusEffect: vi.fn(),
}));
vi.mock('@/components/ui/screen', () => ({
  Screen: (props: { children?: unknown; pinnedHeader?: unknown; wideContext?: unknown }) => {
    seams.screenProps = props as Record<string, unknown>;
    return seams.wideWeb
      ? <>{props.pinnedHeader}{props.children}{props.wideContext}</>
      : <>{props.pinnedHeader}{props.children}</>;
  },
}));
vi.mock('@/components/ui/section', () => ({
  Section: ({ children, title }: { children?: unknown; title?: string | null }) => {
    if (title) {
      seams.sections.push(title);
      seams.layout.push(`section:${title}`);
    }
    return children ?? null;
  },
}));
vi.mock('@/components/themed-text', () => ({ ThemedText: passThrough }));
vi.mock('@/components/ui/action-button', () => ({
  ActionButton: (props: Record<string, unknown>) => { seams.buttons.push(props); return null; },
}));
/*
  Named explicitly rather than through a catch-all Proxy: a Proxy that answers every key also
  answers `then`, which makes the module look like a promise and breaks module loading.
*/
vi.mock('@/components/match/add-player-control', () => ({
  AddPlayerControl: () => { seams.layout.push('add-player'); return null; },
}));
vi.mock('@/components/lineup/angled-formation-pitch', () => ({ AngledFormationPitch: nothing }));
vi.mock('@/components/lineup/formation-pitch', () => ({ FormationPitch: nothing }));
vi.mock('@/components/match/match-lock-progress', () => ({ MatchLockProgress: nothing }));
vi.mock('@/components/match/attendance-row', () => ({ AttendanceRow: nothing }));
vi.mock('@/components/match/roster-row', () => ({ RosterRow: nothing }));
vi.mock('@/components/match/rsvp-control', () => ({
  RsvpControl: (props: ComponentProps<typeof import('@/components/match/rsvp-control')['RsvpControl']>) => { seams.rsvpProps = props; seams.rsvpControls += 1; return null; },
}));
vi.mock('@/components/match/share-match-button', () => ({
  ShareMatchButton: () => { seams.shareControls += 1; return null; },
}));
vi.mock('@/components/match/result-card-share', () => ({ ResultCardShare: () => 'result-card-marker' }));
vi.mock('@/components/ui/back-button', () => ({ BackButton: nothing }));
vi.mock('@/components/ui/alert-dialog', () => ({ AlertDialog: nothing }));
vi.mock('@/components/ui/status-pill', () => ({
  StatusPill: () => { seams.statusPills += 1; return null; },
}));
vi.mock('@/components/match/matchup-strip', () => ({ MatchupStrip: () => 'matchup-marker' }));
vi.mock('@/components/match/role-row', () => ({
  RoleRow: () => { seams.roleRows += 1; return null; },
  roleClaimantAvatarUrl: () => null,
}));
vi.mock('@/hooks/use-theme', async () => {
  const { Colors } = await import('@/constants/theme');
  return { useTheme: () => Colors.dark };
});
vi.mock('@/hooks/use-blocked-ids', () => ({ useBlockedIds: () => ({ state: 'known', ids: new Set() }) }));
vi.mock('@/hooks/use-match-api', () => ({ useMatchApi: () => ({ listSquadMembers: vi.fn() }) }));
vi.mock('@/hooks/use-wide-web-layout', () => ({ useWideWebLayout: () => seams.wideWeb }));
vi.mock('@/hooks/use-match', () => ({
  useMatch: () => new Proxy({
    match: seams.match,
    viewerId: null,
    loading: false,
    pending: false,
    error: null,
    setLineupView: (input: unknown) => { (seams.setLineupView as (i: unknown) => void)(input); },
    remindSquad: seams.remindSquad,
    setRsvp: seams.setRsvp,
  }, { get: (target, key) => (key in target ? target[key as keyof typeof target] : key === 'then' ? undefined : vi.fn()) }),
}));

import { renderStaticScreen, USE_INITIAL_SCREEN_STATE } from '@/test-support/screen-render';
import { RoleRow } from '@/components/match/role-row';
import { RsvpControl } from '@/components/match/rsvp-control';
import { ShareMatchButton } from '@/components/match/share-match-button';
import { StatusPill } from '@/components/ui/status-pill';

const MatchScreen = (await import('@/app/match/[id]')).default;

function countByType(node: unknown, type: unknown): number {
  if (Array.isArray(node)) return node.reduce((count, child) => count + countByType(child, type), 0);
  if (node === null || typeof node !== 'object') return 0;
  const element = node as { type?: unknown; props?: { children?: ReactNode } };
  return (element.type === type ? 1 : 0) + countByType(element.props?.children, type);
}

async function squadMatch(): Promise<MatchDetail> {
  const state = createReviewFixtureState(FIXTURE_ANCHOR);
  const api = createMockApi(state);
  return api.getMatchBySlug('review-squad-upcoming');
}

describe('mobile RSVP side choice on the match screen', () => {
  it('lets a dual home member answer pending matches without offering an unavailable away side', async () => {
    const base = await squadMatch();
    seams.match = { ...base, opponentResponse: { status: 'pending', respondedAt: null },
      viewer: { ...base.viewer, rsvp: null, isHost: false, sideSelectionNeeded: true, viewerSquadId: null } };
    seams.setRsvp.mockClear();
    renderStaticScreen(MatchScreen, { api: createMockApi() });
    expect(seams.rsvpProps!.sideChoice).toBeNull();
    seams.rsvpProps!.onChange({ rsvp: 'in' });
    expect(seams.setRsvp).toHaveBeenCalledExactlyOnceWith({ rsvp: 'in' });
  });
  it.each(['in', 'conditional', 'out'] as const)('sends the chosen squad with a first %s answer', async rsvp => {
    const base = await squadMatch();
    const match = { ...base, viewer: { ...base.viewer, rsvp: null, isHost: false, sideSelectionNeeded: true, viewerSquadId: null } };
    seams.match = match;
    seams.setRsvp.mockClear();
    renderStaticScreen(MatchScreen, { api: createMockApi(), params: { id: match.id },
      state: [...Array(15).fill(USE_INITIAL_SCREEN_STATE), { matchId: match.id, input: { rsvp } }],
    });
    const choice = seams.rsvpProps!.sideChoice!;
    choice.onCancel();
    expect(seams.setRsvp).not.toHaveBeenCalled();
    expect(seams.stateUpdates.at(-1)).toBeNull();
    expect(choice.sides.map((side: { id: string }) => side.id)).toEqual([match.squad.id, match.awaySquad!.id]);
    choice.onChoose('unrelated-squad');
    expect(seams.setRsvp).not.toHaveBeenCalled();
    choice.onChoose(match.awaySquad!.id);
    expect(seams.setRsvp).toHaveBeenCalledExactlyOnceWith({ rsvp, squadId: match.awaySquad!.id });
  });
  it.each(['in', 'conditional', 'out'] as const)('waits for a side instead of sending an ambiguous first %s RSVP', async rsvp => {
    const base = await squadMatch();
    seams.match = { ...base, viewer: { ...base.viewer, rsvp: null, isHost: false, sideSelectionNeeded: true, viewerSquadId: null } };
    seams.setRsvp.mockClear();
    renderStaticScreen(MatchScreen, { api: createMockApi(), state: [...Array(15).fill(USE_INITIAL_SCREEN_STATE), null] });
    seams.rsvpProps!.onChange({ rsvp });
    expect(seams.setRsvp).not.toHaveBeenCalled();
    expect(seams.stateUpdates.at(-1)).toEqual({ matchId: base.id, input: { rsvp } });
  });
  it('keeps the established-side one-tap flow and ignores stale dialog state', async () => {
    const base = await squadMatch();
    seams.match = { ...base, viewer: { ...base.viewer, viewerSquadId: base.squad.id, sideSelectionNeeded: true } };
    seams.setRsvp.mockClear();
    renderStaticScreen(MatchScreen, { api: createMockApi(), state: [...Array(15).fill(USE_INITIAL_SCREEN_STATE), { matchId: 'other-match', input: { rsvp: 'out' } }] });
    expect(seams.rsvpProps!.sideChoice).toBeNull();
    seams.rsvpProps!.onChange({ rsvp: 'conditional' });
    expect(seams.setRsvp).toHaveBeenCalledExactlyOnceWith({ rsvp: 'conditional' });
  });
});

function withView(match: MatchDetail, viewerSquadId: string, awayShares: boolean, mode: 'both' | 'ours') {
  const homeId = match.squad.id;
  const awayId = match.awaySquad!.id;
  const view = resolveSquadLineupView({
    homeSquadId: homeId, awaySquadId: awayId, viewerSquadId,
    homeShares: true, awayShares, overrideMode: mode,
  });
  return {
    ...match,
    squadMatchSettings: {
      ...(match.squadMatchSettings ?? {
        homeMinPlayers: 5, awayMinPlayers: 5, homeConfirmed: 4, awayConfirmed: 4, revision: 0,
      }),
      homeSharesLineup: true,
      awaySharesLineup: awayShares,
    },
    viewer: { ...match.viewer, viewerSquadId, lineupView: view, lineupPreferenceRevision: 3 },
  } as MatchDetail;
}

function render(match: MatchDetail) {
  seams.match = match;
  seams.buttons.length = 0;
  seams.layout.length = 0;
  seams.sections.length = 0;
  seams.setLineupView = vi.fn();
  seams.remindSquad.mockClear();
  seams.screenProps = null;
  seams.statusPills = 0;
  seams.rsvpControls = 0;
  seams.roleRows = 0;
  seams.shareControls = 0;
  const markup = renderStaticScreen(MatchScreen, { api: createMockApi(), params: { id: match.id } });
  return {
    both: seams.buttons.find((props) => props.label === 'Both squads'),
    ours: seams.buttons.find((props) => props.label === 'Only ours'),
    markup,
  };
}

describe('the lineup view toggle on the real match screen', () => {
  it.each([false, true])('keeps unmarked entry lineup-first and declutters the finished screen (wide: %s)', async wide => {
    seams.wideWeb = wide;
    try {
      const base = await squadMatch();
      const finished = { ...base, title: 'EZ DUB🤷‍♂️', status: 'completed' as const,
        awaySquad: null, opponentName: 'Caucasian Invasion',
        roles: base.roles.map(role => ({ ...role, claimedBy: null })),
        mvpResult: { status: 'pending' as const },
        viewer: { ...base.viewer, canRate: true, canVoteMvp: true, hasRatedTeammates: true, ratingsReceivedCount: 4 },
      };
      const shown = render(finished);
      expect(shown.markup).not.toContain('Hidden until everyone has had their say.');
      expect(seams.sections).not.toContain('Your ratings');
      expect(seams.sections[0]).toBe('EZ DUB🤷‍♂️');
      expect(seams.sections.filter(section => section === 'EZ DUB🤷‍♂️')).toHaveLength(1);
      expect(seams.sections).not.toContain('Share the result');
      expect(seams.sections).not.toContain('Match MVP');
      expect(seams.sections).not.toContain('Match roles');
      expect(seams.sections).not.toContain('Match result');
      for (const copy of ['matchup-marker', 'Caucasian Invasion isn&#x27;t on Ballers HQ', 'There is nothing left to answer or claim']) {
        expect(shown.markup).not.toContain(copy);
      }
      expect(shown.markup).toContain('You have rated.');
      expect(shown.markup).toContain('4 teammates have rated you so far.');

      const revealed = render({ ...finished, status: 'settled', roles: base.roles,
        mvpResult: { status: 'revealed', contests: [{ squad: null, outcome: { status: 'awarded',
          winners: [{ playerId: base.players[0]!.id, userId: base.players[0]!.userId,
            displayName: 'MVP winner', avatarUrl: null }] } }] },
        viewer: { ...finished.viewer, canRate: false },
      });
      expect(seams.sections.indexOf('Match Podium')).toBeLessThan(seams.sections.indexOf('Lineup')); // podium always first (owner, 10-21)
      expect(seams.sections).not.toContain('Match MVP');
      expect(seams.sections).not.toContain('Your ratings');
      expect(seams.sections).toContain('Match roles');
      expect(revealed.markup).toContain('The match podium image is not available yet.');
      expect(seams.buttons.some(button => button.label === 'Share match link')).toBe(true);

      render({ ...finished,
        mvpResult: { status: 'revealed', contests: [] },
        viewer: { ...finished.viewer, canRate: true, hasRatedTeammates: false, ratingsGiven: [] },
      });
      expect(seams.sections.indexOf('Match Podium')).toBeLessThan(seams.sections.indexOf('Lineup')); // podium always first (owner, 10-21)
      expect(seams.buttons.some(button => button.label === 'Rate players')).toBe(true);

      const upcoming = render({ ...finished, status: 'filling', viewer: { ...finished.viewer, canRate: false } });
      expect(upcoming.markup).toContain('matchup-marker');
      expect(upcoming.markup).toContain('EZ DUB🤷‍♂️');
      expect(upcoming.markup).toContain('Caucasian Invasion isn&#x27;t on Ballers HQ');
      expect(seams.sections).toContain('Match roles');
    } finally {
      seams.wideWeb = false;
    }
  });

  it.each([false, true])('shows one rated card immediately above the result poster (wide: %s)', async wide => {
    seams.wideWeb = wide;
    try {
      const base = await squadMatch();
      const match = { ...base, title: 'Finished match', status: 'completed' as const, viewer: {
        ...base.viewer, canRate: true, hasRatedTeammates: true, ratingsReceivedCount: 2,
      } };
      const shown = render(match);
      const progress = 'One more needed for your rating to lock.';
      expect(shown.markup).toContain(progress);
      expect(shown.markup.indexOf(progress)).toBeLessThan(shown.markup.indexOf('result-card-marker'));
      expect(shown.markup.indexOf(progress)).toBeLessThan(shown.markup.indexOf(match.venue.name));
      expect(shown.markup.split('You have rated.')).toHaveLength(2);
      expect(seams.sections[0]).toBe('Finished match');

      const legacy = render({ ...match, viewer: { ...match.viewer, hasRatedTeammates: undefined,
        ratingsGiven: [{ playerId: base.players[0]!.id, stars: 4 }] } });
      expect(legacy.markup).toContain(progress);
      for (const viewer of [
        { ...match.viewer, canRate: false },
        { ...match.viewer, hasRatedTeammates: false, ratingsGiven: [] },
      ]) {
        expect(render({ ...match, viewer }).markup).not.toContain('You have rated.');
      }
    } finally {
      seams.wideWeb = false;
    }
  });

  it.each([false, true])('puts an unrated viewer’s rating action before sharing (wide: %s)', async wide => {
    seams.wideWeb = wide;
    try {
      const base = await squadMatch();
      const match = { ...base, title: 'Finished match', status: 'completed' as const, viewer: {
        ...base.viewer, canRate: true, hasRatedTeammates: false, ratingsGiven: [], ratingsReceivedCount: 2,
      } };
      const shown = render(match);
      expect(seams.sections[0]).toBe('Finished match');
      expect(shown.markup.match(/data-testid="match-rating-card"/g)).toHaveLength(1);
      expect(shown.markup.indexOf('match-rating-card')).toBeLessThan(shown.markup.indexOf('result-card-marker'));
      expect(shown.markup).toContain('2 teammates have rated you so far');
      expect(shown.markup).toContain('One more needed for your rating to lock');
      expect(seams.buttons.find(button => button.label === 'Rate players')?.tone).not.toBe('secondary');

      for (const viewer of [
        { ...match.viewer, hasRatedTeammates: true },
        { ...match.viewer, hasRatedTeammates: undefined, ratingsGiven: [{ playerId: base.players[0]!.id, stars: 4 }] },
      ]) {
        const rated = render({ ...match, viewer });
        expect(seams.sections[0]).toBe('Finished match');
        expect(rated.markup.match(/data-testid="match-rating-card"/g)).toHaveLength(1);
        expect(rated.markup.indexOf('match-rating-card')).toBeLessThan(rated.markup.indexOf('result-card-marker'));
        expect(seams.buttons.some(button => button.label === 'Change ratings')).toBe(true);
      }

      render({ ...match, viewer: { ...match.viewer, canRate: false } });
      expect(seams.sections).not.toContain('Rate players');
      expect(seams.buttons.some(button => button.label === 'Rate players')).toBe(false);
    } finally {
      seams.wideWeb = false;
    }
  });

  it.each(['home', 'away'] as const)('keeps the %s chair edit action and lineup through grace on older payloads', async side => {
    const base = await squadMatch();
    const detail = withView(base, side === 'home' ? base.squad.id : base.awaySquad!.id, true, 'both');
    const grace = { ...detail, status: 'completed' as const,
      kickoffAt: new Date(Date.now() - (detail.durationMin + 19) * 60_000).toISOString(),
      lineup: { ...detail.lineup, generatedAt: new Date().toISOString(), controllerEditingClosesAt: undefined },
      viewer: { ...detail.viewer, canEditLineup: true } };
    const shown = render(grace);
    expect(seams.sections).toContain('Lineup');
    expect(seams.buttons.some(button => button.label === 'Edit lineup')).toBe(true);
    expect(shown.markup).toContain('Running over? Lineup stays open until');
    render({ ...grace, kickoffAt: new Date(Date.now() - (detail.durationMin + 20) * 60_000).toISOString() });
    expect(seams.buttons.some(button => button.label === 'Edit lineup')).toBe(false);
  });
  it.each([false, true])('offers a finished in-squad split and edit audit until reveal (wide %s)', async wide => {
    seams.wideWeb = wide;
    try {
      const base = await squadMatch();
      const detail = { ...base, awaySquad: null, opponentName: null, status: 'completed' as const,
        endedAt: new Date(Date.now() - 3600000).toISOString(), ratingsRevealedAt: null,
        players: base.players.map(player => ({ ...player, team: null, lineupSlot: null })),
        lineup: { ...base.lineup, generatedAt: null, controllerEditingClosesAt: new Date(Date.now() + 3600000).toISOString(),
          afterFullTimeEdit: { at: new Date().toISOString(), displayName: 'Mante' } },
        viewer: { ...base.viewer, canEditLineup: true } };
      const shown = render(detail);
      expect(shown.markup).toContain('Edited after full time by Mante');
      expect(seams.buttons.some(button => button.label === 'Split into Team A / Team B')).toBe(true);
      render({ ...detail, ratingsRevealedAt: new Date().toISOString() });
      expect(seams.buttons.some(button => button.label === 'Split into Team A / Team B')).toBe(false);
      render({ ...detail, viewer: { ...detail.viewer, canEditLineup: false, isHost: false } });
      expect(seams.buttons.some(button => button.label === 'Split into Team A / Team B')).toBe(false);
    } finally { seams.wideWeb = false; }
  });
  it('gives the eligible controller one reminder button at narrow and wide widths', async () => {
    const base = await squadMatch();
    const match = {
      ...base,
      kickoffAt: new Date(Date.now() + 4 * 60 * 60_000).toISOString(),
      viewer: {
        ...base.viewer,
        canRemindSquad: true,
        remindSquadId: base.squad.id,
        remindSquadAvailableAt: null,
      },
    } as MatchDetail;

    seams.wideWeb = false;
    render(match);
    expect(seams.buttons.filter((button) => button.label === 'Remind the squad')).toHaveLength(1);
    expect(seams.sections).toContain('Reach the squad');

    seams.wideWeb = true;
    render(match);
    const [button] = seams.buttons.filter((candidate) => candidate.label === 'Remind the squad');
    expect(button).toBeDefined();
    expect(button?.disabled).toBe(false);
    (button?.onPress as (() => void))();
    expect(seams.remindSquad).toHaveBeenCalledWith({ squadId: base.squad.id });

    seams.wideWeb = false;
  });

  it('gives wide web one owner for status, RSVP, roles, and sharing while keeping narrow composition', async () => {
    const match = {
      ...(await squadMatch()),
      // Keep sharing inside its real time boundary regardless of the day this regression runs.
      kickoffAt: new Date(Date.now() + 86_400_000).toISOString(),
    } as MatchDetail;

    seams.wideWeb = false;
    render(match);
    expect(seams.screenProps?.wideLayout).toBe(true);
    expect(seams.screenProps?.wideContext).toBeUndefined();
    expect(countByType(seams.screenProps?.pinnedHeader, StatusPill)).toBe(1);
    expect(countByType(seams.screenProps?.children, RsvpControl)).toBe(1);
    expect(countByType(seams.screenProps?.children, RoleRow)).toBe(match.roles.length);
    expect(countByType(seams.screenProps?.children, ShareMatchButton)).toBe(1);
    expect(seams.statusPills).toBe(1);
    expect(seams.rsvpControls).toBe(1);
    expect(seams.roleRows).toBe(match.roles.length);
    expect(seams.shareControls).toBe(1);

    seams.wideWeb = true;
    render(match);
    expect(seams.screenProps?.wideContext).toBeDefined();
    expect(countByType(seams.screenProps?.pinnedHeader, StatusPill)).toBe(0);
    expect(countByType(seams.screenProps?.wideContext, StatusPill)).toBe(1);
    expect(countByType(seams.screenProps?.children, RsvpControl)).toBe(0);
    expect(countByType(seams.screenProps?.wideContext, RsvpControl)).toBe(1);
    expect(countByType(seams.screenProps?.children, RoleRow)).toBe(0);
    expect(countByType(seams.screenProps?.wideContext, RoleRow)).toBe(match.roles.length);
    expect(countByType(seams.screenProps?.children, ShareMatchButton)).toBe(0);
    expect(countByType(seams.screenProps?.wideContext, ShareMatchButton)).toBe(1);
    expect(seams.sections).toContain('Match status');
    expect(seams.sections).toContain('Your RSVP');
    expect(seams.sections).toContain('Match roles');
    expect(seams.sections).toContain('Share');
    expect(seams.statusPills).toBe(1);
    expect(seams.rsvpControls).toBe(1);
    expect(seams.roleRows).toBe(match.roles.length);
    expect(seams.shareControls).toBe(1);

    seams.wideWeb = false;
  });

  it('keeps the compact match facts together and puts decisions in their settled order', async () => {
    const base = await squadMatch();
    const match = {
      ...base,
      headToHead: base.headToHead ?? {
        opponent: base.awaySquad!,
        wins: 0,
        draws: 0,
        losses: 0,
        disputesRaisedBySubject: 0,
        disputesRaisedByOpponent: 0,
        unreportedBySubject: 0,
        unreportedByOpponent: 0,
      },
      viewer: { ...base.viewer, canManageMatch: true },
    } as MatchDetail;

    const rendered = render(match);

    expect(seams.sections.indexOf('Lineup')).toBeLessThan(seams.sections.indexOf('Match details'));
    expect(seams.sections).not.toContain('Head to head');
    expect(seams.sections.indexOf('Your RSVP')).toBeLessThan(seams.sections.indexOf('Check-in'));
    expect(seams.layout.indexOf('add-player')).toBeLessThan(seams.layout.indexOf('section:Match details'));
    expect(seams.layout.indexOf('section:Match details')).toBeLessThan(seams.layout.indexOf('section:Call it off'));
    expect(seams.buttons.some((button) => button.label === 'Edit notes')).toBe(true);
    expect(seams.buttons.some((button) => button.label === 'Edit title and notes')).toBe(false);
    expect(rendered.markup).toContain('HEAD TO HEAD');
    expect(rendered.markup).toContain('First meeting');
    expect(rendered.markup).toContain('Knollcrest United are in');
    expect(rendered.markup).not.toContain('CHALLENGE ACCEPTED');
    expect(rendered.markup).not.toContain('Each squad locks on its own number');
  });

  it.each(['home', 'away'] as const)('goes from both to ours and back again, as the %s reader', async (chair) => {
    const base = await squadMatch();
    const side = chair === 'home' ? base.squad.id : base.awaySquad!.id;

    // Owner, 2026-09-15: the choice in force is green (primary); the other is outlined.
    const onBoth = render(withView(base, side, true, 'both'));
    expect(onBoth.both?.tone).toBe('primary');
    expect(onBoth.ours?.tone).toBe('secondary');
    (onBoth.ours?.onPress as () => void)();
    expect(seams.setLineupView).toHaveBeenCalledWith({
      mode: 'ours', sideSquadId: side, expectedPreferenceRevision: 3,
    });

    /**
     * The step that failed: the server's own projection for "ours" narrows visibility, and the
     * first predicate read visibility — so the control was gone here.
     */
    const onOurs = render(withView(base, side, true, 'ours'));
    expect(onOurs.ours?.tone).toBe('primary');
    expect(onOurs.both?.tone).toBe('secondary');
    (onOurs.both?.onPress as () => void)();
    expect(seams.setLineupView).toHaveBeenCalledWith({
      mode: 'both', sideSquadId: side, expectedPreferenceRevision: 3,
    });
  });

  /**
   * **Shown, but disabled, against a private opponent — owner 2026-09-14.** A hidden control read as
   * a missing feature; a disabled one still never offers the view the server will not serve.
   */
  it('never offers a private opponent view to the home reader, in either mode', async () => {
    const base = await squadMatch();
    for (const mode of ['both', 'ours'] as const) {
      const rendered = render(withView(base, base.squad.id, false, mode));
      expect(rendered.both?.disabled).toBe(true);
      // "Only ours" is what applies against a private opponent, so it is the green one.
      expect(rendered.ours?.tone).toBe('primary');
    }
  });
});
