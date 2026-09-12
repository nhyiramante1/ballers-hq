import type { MatchDetail, MyProfile, PlayerSummary, UserBlock } from '@campus-ball/shared/contract';
import { createMockApi } from '@campus-ball/shared/mock';
import { describe, expect, it, vi } from 'vitest';

const checkInSeams = vi.hoisted(() => ({
  submit: null as null | (() => Promise<void>),
  skipped: [] as boolean[],
}));

type BlockedPlayersSectionProps = {
  blocks: readonly UserBlock[];
  loading: boolean;
  pendingUserId: string | null;
  error: string | null;
  onUnblock: (block: UserBlock) => void;
};

const blockedPlayerSeams = vi.hoisted(() => ({
  props: null as BlockedPlayersSectionProps | null,
}));

function requireBlockedPlayerProps(): BlockedPlayersSectionProps {
  const props = blockedPlayerSeams.props;
  if (props === null) throw new Error('Account did not render blocked-player management');
  return props;
}

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  const { takeStaticScreenState } = await import('@/test-support/static-screen-state');
  const useState = ((initial: unknown) => {
    const next = takeStaticScreenState();
    return next.overridden ? [next.value, () => {}] : actual.useState(initial);
  }) as typeof actual.useState;
  return { ...actual, useState };
});

vi.mock('expo-image', () => ({ Image: 'img' }));
vi.mock('expo-symbols', () => ({ SymbolView: () => null }));
vi.mock('expo-location', () => ({
  Accuracy: { High: 4 },
  PermissionStatus: { GRANTED: 'granted' },
  getCurrentPositionAsync: async () => ({
    coords: { latitude: 40.7128, longitude: -74.006, accuracy: 5 },
  }),
  hasServicesEnabledAsync: async () => true,
  requestForegroundPermissionsAsync: async () => ({ status: 'granted' }),
}));

vi.mock('expo-router', async () => {
  const support = await import('@/test-support/screen-render');
  return {
    router: support.staticRouter,
    useFocusEffect: () => {},
    useLocalSearchParams: support.useStaticRouteParams,
    usePathname: support.useStaticPathname,
  };
});
vi.mock('@/hooks/use-match-api', async () => {
  const { useStaticMatchApi } = await import('@/test-support/screen-render');
  return { useMatchApi: useStaticMatchApi };
});
vi.mock('@/providers/auth-session-provider', async () => {
  const { useStaticAuthClient } = await import('@/test-support/screen-render');
  return { useAuthClient: useStaticAuthClient };
});
vi.mock('@/providers/experience-mode-provider', async () => {
  const { useStaticExperienceMode } = await import('@/test-support/screen-render');
  return { useExperienceMode: useStaticExperienceMode };
});
vi.mock('@/hooks/use-match', async () => {
  const { useStaticScreenValue } = await import('@/test-support/screen-render');
  return { useMatch: () => useStaticScreenValue('matchHook') };
});
vi.mock('@/hooks/use-blocked-ids', () => ({
  useBlockedIds: () => ({ state: 'known', ids: new Set<string>() }),
}));
vi.mock('@/hooks/use-og-reveal-store', () => ({
  useOgRevealStore: () => ({
    read: () => { throw new Error('OG reveal read ran during static render'); },
    write: () => { throw new Error('OG reveal write ran during static render'); },
  }),
}));
vi.mock('@/view-models/check-in-location', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/view-models/check-in-location')>();
  return {
    ...actual,
    checkInVerificationNotice: (skipped: boolean) => {
      checkInSeams.skipped.push(skipped);
      return actual.checkInVerificationNotice(skipped);
    },
  };
});
vi.mock('@/components/match/check-in-panel', () => ({
  CheckInPanel: ({ onSubmit }: { onSubmit: () => Promise<void> }) => {
    checkInSeams.submit = onSubmit;
    return 'CHECK_IN_PANEL';
  },
}));
vi.mock('@/components/account/blocked-players-section', () => ({
  BlockedPlayersSection: (props: BlockedPlayersSectionProps) => {
    blockedPlayerSeams.props = props;
    return 'BLOCKED_PLAYERS_SECTION';
  },
}));
vi.mock('@/components/player/player-safety-actions', () => ({
  PlayerSafetyActions: ({ blockState }: { blockState: string }) => `PLAYER_SAFETY_ACTIONS:${blockState}`,
}));
/**
 * The ratings-entry assertion is above the lineup builder. Replacing this leaf removes pitch
 * layout, gesture recognition, and lineup interaction; this suite may not make claims about them.
 */
vi.mock('@/components/lineup/formation-pitch', () => ({ FormationPitch: () => null }));
/**
 * Demo avatars resolve Metro numeric assets that React Native Web's server renderer cannot map.
 * This removes avatar imagery only; no assertion here concerns identity artwork or its layout.
 */
vi.mock('@/components/ui/avatar', () => ({ Avatar: () => null }));
/**
 * Jersey and crest artwork also use Metro-only numeric assets. These leaves are replaced so the
 * safety-composition test makes no claim about profile artwork, badge imagery, or their layout.
 */
vi.mock('@/components/player/jersey-card', () => ({ JerseyCard: () => null }));
vi.mock('@/components/player/rating-crest', () => ({ RatingCrest: () => null }));

import AccountScreen from '@/app/account';
import CheckInScreen from '@/app/check-in/[id]';
import MatchDetailScreen from '@/app/match/[id]';
import PlayerProfileScreen from '@/app/player/[id]';
import RatingsReceivedScreen from '@/app/ratings-received/[id]';
import { renderStaticScreen, USE_INITIAL_SCREEN_STATE } from '@/test-support/screen-render';

const api = createMockApi();
const initial = USE_INITIAL_SCREEN_STATE;

const player = {
  id: 'player-ada',
  userId: 'user-ada',
  displayName: 'Ada Keeper',
  nickname: null,
  jerseyNo: null,
  avatarUrl: null,
  badge: 'none',
  showRate: null,
  punctualityMinutes: null,
  matchesPlayed: 0,
  snapHandle: null,
  positions: [],
  shirtNumber: null,
  matchNotificationsEnabled: true,
  visibility: 'public',
} as unknown as MyProfile & PlayerSummary;

const block = {
  blockedUserId: 'user-grace',
  displayName: 'Grace Striker',
} as UserBlock;

describe('mobile screen composition', () => {
  it('passes loaded blocks and the working unblock action from Account', () => {
    blockedPlayerSeams.props = null;
    const unblockUser = vi.fn(async (_userId: string): Promise<void> => {});
    const accountApi = Object.assign(Object.create(api) as typeof api, { unblockUser });
    const markup = renderStaticScreen(AccountScreen, {
      api: accountApi,
      pathname: '/account',
      state: [
        player,
        false,
        initial,
        initial,
        null,
        initial,
        initial,
        initial,
        initial,
        [block],
        false,
        null,
        null,
      ],
    });

    expect(markup).toContain('BLOCKED_PLAYERS_SECTION');
    const blockedPlayersProps = requireBlockedPlayerProps();
    expect(blockedPlayersProps.blocks).toEqual([block]);

    blockedPlayersProps.onUnblock(block);
    expect(unblockUser).toHaveBeenCalledWith(block.blockedUserId);
  });

  it('renders the ratings-screen entry for a revealed match result', async () => {
    const summary = (await api.listMatches())[0];
    const loaded = await api.getMatch(summary.id);
    const match: MatchDetail = {
      ...loaded,
      ratingReceived: { status: 'revealed', averageStars: 4.5, raterNames: ['Ada Keeper', 'Grace Striker', 'Lin Midfielder'] },
    };
    const idle = () => {};
    const matchHook = {
      match,
      viewerId: match.players[0]?.id ?? null,
      loading: false,
      pending: false,
      error: null,
      refresh: idle,
      setRsvp: idle,
      transferHost: idle,
      generateLineup: idle,
      claimRole: idle,
      releaseRole: idle,
      cancelMatch: idle,
      approveGuest: idle,
      rejectGuest: idle,
      addPlayer: idle,
      removePlayer: idle,
      vouchForPlayer: idle,
    };

    const markup = renderStaticScreen(MatchDetailScreen, {
      api,
      params: { id: match.id },
      pathname: `/match/${match.id}`,
      values: { matchHook },
    });

    expect(markup).toContain('See who rated you');
  });

  it('renders revealed rater names and the anonymity disclosure without the aggregate score', async () => {
    const summary = (await api.listMatches())[0];
    const loaded = await api.getMatch(summary.id);
    const match: MatchDetail = {
      ...loaded,
      ratingReceived: {
        status: 'revealed',
        averageStars: 4.5,
        raterNames: ['Ada Keeper', 'Grace Striker', 'Lin Midfielder'],
      },
    };

    const markup = renderStaticScreen(RatingsReceivedScreen, {
      api,
      params: { id: match.id },
      pathname: `/ratings-received/${match.id}`,
      state: [match, false, null],
    });

    expect(markup).toContain('Ada Keeper');
    expect(markup).toContain('Grace Striker');
    expect(markup).toContain('Lin Midfielder');
    expect(markup).toContain('Scores stay anonymous. This list does not show who gave which rating.');
    expect(markup).not.toContain('4.5');
  });

  it('calls the verification rule from the rendered check-in path', async () => {
    checkInSeams.submit = null;
    checkInSeams.skipped = [];
    const match = {
      id: 'match-one',
      venue: {
        name: 'Civic Pitch',
        latitude: 40.7128,
        longitude: -74.006,
        checkinRadiusM: 100,
      },
      players: [],
    } as unknown as MatchDetail;
    const checkedIn = {
      ...match,
      checkInVerificationSkipped: true,
      players: [{ id: 'player-one', checkedInAt: '2026-09-11T12:00:00.000Z', attendance: 'present' }],
    } as MatchDetail;
    const checkInApi = Object.assign(Object.create(api) as typeof api, {
      checkIn: async () => checkedIn,
    });
    const markup = renderStaticScreen(CheckInScreen, {
      api: checkInApi,
      params: { id: 'match-one' },
      pathname: '/check-in/match-one',
      state: [match, false, false, null, false, null, null],
    });

    expect(markup).toContain('CHECK_IN_PANEL');
    expect(checkInSeams.submit).not.toBeNull();
    await (checkInSeams.submit as unknown as () => Promise<void>)();
    expect(checkInSeams.skipped).toEqual([true]);
  });

  it('renders the skipped-verification notice in the successful check-in state', () => {
    const notice = 'Recorded without a location check — nobody confirmed you were at the venue.';
    const checkedIn = {
      id: 'match-one',
      venue: { name: 'Civic Pitch' },
      players: [],
    } as unknown as MatchDetail;

    const markup = renderStaticScreen(CheckInScreen, {
      api,
      params: { id: 'match-one' },
      pathname: '/check-in/match-one',
      state: [checkedIn, false, false, null, false, 'present', notice],
    });

    expect(markup).toContain('You are present');
    expect(markup).toContain(notice);
  });

  it('renders player safety actions with the resolved block state', () => {
    const markup = renderStaticScreen(PlayerProfileScreen, {
      api,
      params: { id: player.id },
      pathname: `/player/${player.id}`,
      state: [player, null, false, false, 'blocked'],
    });

    expect(markup).toContain('PLAYER_SAFETY_ACTIONS:blocked');
  });
});
