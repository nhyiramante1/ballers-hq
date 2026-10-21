import type { AppMode, MatchDetail, MyProfile, PlayerSummary, UserBlock } from '@campus-ball/shared/contract';
import { createMockApi, createReviewFixtureState } from '@campus-ball/shared/mock';
import { describe, expect, it, vi } from 'vitest';

const checkInSeams = vi.hoisted(() => ({
  submit: null as null | (() => Promise<void>),
  skipped: [] as boolean[],
}));

const ogRevealSeams = vi.hoisted(() => ({
  seenByAccount: {} as Record<string, string>,
  reads: [] as string[],
  writes: [] as Array<[string, string]>,
}));

const screenStateSeams = vi.hoisted(() => ({
  updates: [] as unknown[],
}));

const ratingSeams = vi.hoisted(() => ({
  inputs: [] as unknown[],
}));

const actionSeams = vi.hoisted(() => ({
  buttons: [] as { label: string; checked?: boolean | 'mixed'; tone?: string; onPress?: (event: unknown) => void }[],
}));

const appModeSeams = vi.hoisted(() => ({ appMode: 'playing' as AppMode }));
const layoutSeams = vi.hoisted(() => ({ wide: false }));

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
    return next.overridden
      ? [next.value, (value: unknown) => { screenStateSeams.updates.push(value); }]
      : actual.useState(initial);
  }) as typeof actual.useState;
  return { ...actual, useState };
});

vi.mock('expo-image', () => ({ Image: 'img' }));
vi.mock('expo-symbols', () => ({ SymbolView: () => null }));
// The Account screen previews CV-181's update dialogs for the demo, and `AlertDialog` draws on
// `expo-blur`, whose module graph reaches `expo-modules-core` and its `__DEV__` logger setup. Same
// class of hazard `native-build-version` is split for: a native import taking down collection.
vi.mock('expo-blur', () => ({ BlurView: 'blur-view' }));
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
vi.mock('@/hooks/use-wide-web-layout', () => ({ useWideWebLayout: () => layoutSeams.wide }));
vi.mock('@/providers/auth-session-provider', async () => {
  const { useStaticAuthClient } = await import('@/test-support/screen-render');
  return { useAuthClient: useStaticAuthClient };
});
vi.mock('@/providers/experience-mode-provider', async () => {
  const { useStaticExperienceMode } = await import('@/test-support/screen-render');
  return { useExperienceMode: useStaticExperienceMode };
});
vi.mock('@/providers/app-mode-provider', () => ({
  useAppMode: () => ({ appMode: appModeSeams.appMode, setAppMode: () => undefined }),
}));
vi.mock('@/hooks/use-match', async () => {
  const { useStaticScreenValue } = await import('@/test-support/screen-render');
  return { useMatch: () => useStaticScreenValue('matchHook') };
});
vi.mock('@/hooks/use-blocked-ids', () => ({
  useBlockedIds: () => ({ state: 'known', ids: new Set<string>() }),
}));
vi.mock('@/hooks/use-og-reveal-store', () => ({
  useOgRevealStore: () => ({
    read: async (accountId: string) => {
      ogRevealSeams.reads.push(accountId);
      return ogRevealSeams.seenByAccount[accountId] ?? null;
    },
    write: async (accountId: string, revealedAt: string) => {
      ogRevealSeams.writes.push([accountId, revealedAt]);
      ogRevealSeams.seenByAccount[accountId] = revealedAt;
    },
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
vi.mock('@/view-models/received-rating', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/view-models/received-rating')>();
  return {
    ...actual,
    revealedRaterNames: (value: Parameters<typeof actual.revealedRaterNames>[0]) => {
      ratingSeams.inputs.push(value);
      return actual.revealedRaterNames(value);
    },
  };
});
vi.mock('@/components/ui/action-button', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/components/ui/action-button')>();
  return {
    ...actual,
    ActionButton: (props: Parameters<typeof actual.ActionButton>[0]) => {
      actionSeams.buttons.push({
        label: props.label,
        checked: props.accessibilityState?.checked,
        tone: props.tone,
        onPress: props.onPress as ((event: unknown) => void) | undefined,
      });
      return actual.ActionButton(props);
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
  PlayerSafetyActions: ({ blockState, isSelf }: { blockState: string; isSelf: boolean | null }) =>
    isSelf === true ? null : `PLAYER_SAFETY_ACTIONS:${blockState}`,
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
// Reanimated's native worklet entry cannot load in the server renderer. These stand-ins retain
// the loading labels that this composition suite proves while leaving animation to its own tests.
vi.mock('@/components/ui/loading-ball', () => ({
  LoadingBall: ({ label }: { label: string }) => label,
  CenteredLoadingScreen: ({ label }: { label: string }) => label,
}));
/**
 * Jersey and crest artwork also use Metro-only numeric assets. These leaves are replaced so the
 * safety-composition test makes no claim about profile artwork, badge imagery, or their layout.
 */
vi.mock('@/components/player/jersey-card', () => ({ JerseyCard: () => null }));
vi.mock('@/components/player/rating-crest', () => ({ RatingCrest: () => null }));

import AccountScreen from '@/app/account';
import NotificationsScreen from '@/app/notifications';
import ProfileTab from '@/app/(tabs)/profile';
import CheckInScreen from '@/app/check-in/[id]';
import MatchDetailScreen from '@/app/match/[id]';
import PlayerProfileScreen from '@/app/player/[id]';
import RateMatchScreen from '@/app/rate/[id]';
import RatingsReceivedScreen from '@/app/ratings-received/[id]';
import { MatchCard } from '@/components/ui/match-card';
import { MatchRowCompact } from '@/components/ui/match-row-compact';
import { SquadNextMatch } from '@/components/squad/squad-next-match';
import { renderStaticScreen, staticRouter, USE_INITIAL_SCREEN_STATE } from '@/test-support/screen-render';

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
  matchCallsNotificationsEnabled: true,
  checkInNotificationsEnabled: true,
  squadReachNotificationsEnabled: true,
  resultsNotificationsEnabled: true,
  squadAdminNotificationsEnabled: true,
  allowCrossSquadRatings: false,
  supportsSquadMatchSettings: true,
  lineupViewMode: 'both',
  lineupViewRevision: 7,
  visibility: 'public',
} as unknown as MyProfile & PlayerSummary;

const block = {
  blockedUserId: 'user-grace',
  displayName: 'Grace Striker',
} as UserBlock;

describe('mobile screen composition', () => {
  it('holds account actions until the profile request resolves', () => {
    actionSeams.buttons = [];
    const markup = renderStaticScreen(AccountScreen, {
      api,
      pathname: '/account',
    });

    expect(markup).toContain('ACCOUNT');
    expect(markup).toContain('Loading account…');
    expect(markup).not.toContain('Sign out');
    expect(markup).not.toContain('HELP &amp; POLICIES');
    expect(markup).not.toContain('Delete account');
    expect(actionSeams.buttons).toEqual([]);
  });

  it('keeps sign out reachable when the resolved profile request failed', () => {
    actionSeams.buttons = [];
    const markup = renderStaticScreen(AccountScreen, {
      api,
      pathname: '/account',
      state: [null, false],
    });

    expect(markup).toContain('Sign out');
    expect(actionSeams.buttons).toEqual(expect.arrayContaining([
      expect.objectContaining({ label: 'Sign out' }),
    ]));
  });

  it('passes loaded blocks and removes only the row whose working unblock action succeeds', async () => {
    blockedPlayerSeams.props = null;
    screenStateSeams.updates = [];
    actionSeams.buttons = [];
    const unblockUser = vi.fn(async (_userId: string): Promise<void> => {});
    const updateAccountLineupView = vi.fn(async () => ({
      ...player,
      lineupViewMode: 'ours' as const,
      lineupViewRevision: 8,
    }));
    const accountApi = Object.assign(Object.create(api) as typeof api, {
      unblockUser,
      updateAccountLineupView,
    });
    const markup = renderStaticScreen(AccountScreen, {
      api: accountApi,
      pathname: '/account',
      state: [
        player,
        false,
        initial,
        initial,
        initial,
        false,
        false,
        false,
        false,
        false,
        false,
        [block],
        false,
        null,
        null,
      ],
    });

    expect(markup).toContain('BLOCKED_PLAYERS_SECTION');
    // Account redesign, owner 2026-09-25: the setting is a row titled for what it does, in PRIVACY.
    expect(markup).toContain('PRIVACY');
    expect(markup).toContain('Show my match rating to others');
    expect(markup).toContain('When off, others see your place in the day&#x27;s ranking but not your score.');
    expect(markup).toContain('Let opponents rate me');
    expect(markup).toContain('Opponents&#x27; ratings count toward your player rating');
    expect(markup).toContain('When both squads share lineups');
    expect(actionSeams.buttons).toEqual(expect.arrayContaining([
      // Owner, 2026-09-15: the selected default is the green box (primary), not a check mark.
      expect.objectContaining({ label: 'Both squads', checked: true, tone: 'primary' }),
      expect.objectContaining({ label: 'Only ours', checked: false, tone: 'secondary' }),
    ]));
    actionSeams.buttons.find((button) => button.label === 'Only ours')?.onPress?.(undefined);
    await vi.waitFor(() => {
      expect(updateAccountLineupView).toHaveBeenCalledWith({
        mode: 'ours',
        expectedPreferenceRevision: 7,
      });
    });
    const blockedPlayersProps = requireBlockedPlayerProps();
    expect(blockedPlayersProps.blocks).toEqual([block]);

    blockedPlayersProps.onUnblock(block);
    expect(unblockUser).toHaveBeenCalledWith(block.blockedUserId);
    await vi.waitFor(() => {
      expect(screenStateSeams.updates.some((value) => typeof value === 'function')).toBe(true);
    });
    const removeBlock = screenStateSeams.updates.find(
      (value): value is (blocks: UserBlock[]) => UserBlock[] => typeof value === 'function',
    );
    if (!removeBlock) throw new Error('Successful unblock did not update the loaded block rows');
    const otherBlock = { blockedUserId: 'user-lin', displayName: 'Lin Midfielder' } as UserBlock;
    expect(removeBlock([block, otherBlock])).toEqual([otherBlock]);
  });

  /**
   * **The account page's grouping — owner 2026-09-25.** Three things the redesign states, each of
   * which a well-meant later edit could undo: Sign out sits by your name, not mid-page; the help and
   * policy links are rows, not five full-width buttons; Delete account is last, far from Sign out.
   */
  it('groups the account page: sign out by your name, help as rows, delete last', () => {
    actionSeams.buttons = [];
    const markup = renderStaticScreen(AccountScreen, {
      api,
      pathname: '/account',
      state: [player, false, initial, initial, initial, false, false, false, false, false, false, [], false, null, null],
    });
    const at = (text: string) => markup.indexOf(text);

    expect(at('Sign out')).toBeGreaterThan(-1);
    expect(at('Sign out')).toBeLessThan(at('NOTIFICATIONS'));
    for (const group of ['NOTIFICATIONS', 'PRIVACY', 'MATCHES', 'HELP &amp; POLICIES']) {
      expect(markup).toContain(group);
    }
    expect(at('Copyright')).toBeGreaterThan(at('HELP &amp; POLICIES'));
    expect(at('Delete account')).toBeGreaterThan(at('Copyright'));
    const buttonLabels = actionSeams.buttons.map((button) => button.label);
    for (const link of ['Show me around', 'Support', 'Privacy policy', 'Community standards', 'Copyright']) {
      expect(buttonLabels).not.toContain(link);
    }
  });

  it('shows the trimmed tab account only while organising and restores every player section', () => {
    const form = {
      displayName: player.displayName,
      nickname: '',
      snapHandle: '',
      jerseyNo: '',
      positions: [],
    };
    const organisingPlayer = { ...player, canOrganize: true, appMode: 'organizing' };
    const state = [organisingPlayer, false, false, null, form];
    appModeSeams.appMode = 'organizing';
    const organising = renderStaticScreen(ProfileTab, {
      api,
      pathname: '/profile',
      state,
    });

    expect(organising).toContain('Notifications');
    expect(organising).toContain('All on');
    expect(organising).not.toContain('aria-label="Back"');
    for (const playerOnly of ['NICKNAME / DISPLAY NAME', 'SHIRT NUMBER', 'POSITIONS', 'PRIVACY', 'MATCHES']) {
      expect(organising).not.toContain(playerOnly);
    }

    layoutSeams.wide = true;
    actionSeams.buttons = [];
    const wideOrganising = renderStaticScreen(ProfileTab, {
      api,
      pathname: '/profile',
      state,
    });
    layoutSeams.wide = false;
    expect(wideOrganising).toContain('aria-label="Profile context"');
    expect(wideOrganising).toContain('Send feedback');
    expect(wideOrganising).not.toContain('Show me around');
    expect(wideOrganising).not.toContain('Report a bug or ask for something');
    expect(wideOrganising).not.toContain('APPEARANCE');
    expect(actionSeams.buttons.filter((button) => button.label === 'Switch to playing')).toHaveLength(1);

    appModeSeams.appMode = 'playing';
    const playing = renderStaticScreen(AccountScreen, {
      api,
      pathname: '/account',
      state: [{ ...organisingPlayer, appMode: 'playing' }, false, false, null, form],
    });
    expect(playing).toContain('Notifications');
    expect(playing).toContain('All on');
    for (const restored of ['NICKNAME / DISPLAY NAME', 'SHIRT NUMBER', 'POSITIONS', 'PRIVACY', 'MATCHES']) {
      expect(playing).toContain(restored);
    }
  });

  it('renders notification delivery, categories, and required service alerts on the detail screen', () => {
    const markup = renderStaticScreen(NotificationsScreen, {
      api,
      pathname: '/notifications',
      state: [player, false, null, null],
    });

    for (const text of [
      'DELIVERY', 'Match calls &amp; reminders', 'Check-in', 'Squad asks &amp; pings',
      'Results &amp; ratings', 'Squad admin', 'ALWAYS ON', 'Cancellations',
      'Host handovers', 'Account &amp; safety', 'Required',
    ]) expect(markup).toContain(text);
  });

  it('renders the ratings-screen entry for a revealed match result', async () => {
    actionSeams.buttons = [];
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
    expect(markup).toMatch(/>90</);
    const entry = actionSeams.buttons.find((button) => button.label === 'See who rated you');
    expect(entry).toBeDefined();
    const push = vi.fn();
    const originalPush = staticRouter.push;
    staticRouter.push = push as unknown as typeof staticRouter.push;
    try {
      entry?.onPress?.({});
      expect(push).toHaveBeenCalledWith(`/ratings-received/${match.id}`);
    } finally {
      staticRouter.push = originalPush;
    }
  });

  it('renders the 0–100 aggregate above rater names without pairing individual scores', async () => {
    ratingSeams.inputs = [];
    const summary = (await api.listMatches())[0];
    const loaded = await api.getMatch(summary.id);
    const ratingReceived = {
      status: 'revealed' as const,
      averageStars: 3.7,
      raterNames: ['Ada Keeper', 'Grace Striker', 'Lin Midfielder'],
    };
    const match: MatchDetail = {
      ...loaded,
      ratingReceived,
    };

    const markup = renderStaticScreen(RatingsReceivedScreen, {
      api,
      params: { id: match.id },
      pathname: `/ratings-received/${match.id}`,
      state: [match, false, null],
    });

    expect(markup).toContain('Ada Keeper');
    expect(markup).toContain('74');
    expect(markup).not.toContain('/ 10');
    expect(markup).toContain('Grace Striker');
    expect(markup).toContain('Lin Midfielder');
    expect(markup).toContain('Scores stay anonymous. This list does not show who gave which rating.');
    expect(ratingSeams.inputs).toHaveLength(1);
    expect(ratingSeams.inputs[0]).toBe(ratingReceived);
    const belowQuorum = renderStaticScreen(RatingsReceivedScreen, {
      api, params: { id: match.id },
      state: [{ ...match, ratingReceived: { status: 'revealed', averageStars: 4.9, raterNames: ['Ada Keeper'] } }, false, null],
    });
    expect(belowQuorum).not.toMatch(/>98</);
  });

  it('renders the seeded off-app opponent on both its demo card and match screen', async () => {
    const state = createReviewFixtureState(new Date('2030-03-01T12:00:00.000Z'));
    const reviewApi = createMockApi(state);
    const seeded = state.matches.find((row) => row.slug === 'review-off-app-upcoming')!;
    const match = await reviewApi.getMatch(seeded.id);
    const MatchCardProbe = () => <MatchCard match={match} />;

    const card = renderStaticScreen(MatchCardProbe, { api: reviewApi });
    expect(card).toContain('Eastside Rovers');
    expect(card).toContain('Not on the app');

    const idle = () => {};
    const matchHook = {
      match,
      viewerId: state.currentUserId,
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
    const screen = renderStaticScreen(MatchDetailScreen, {
      api: reviewApi,
      params: { id: match.id },
      pathname: `/match/${match.id}`,
      values: { matchHook },
    });
    expect(screen).toContain('Eastside Rovers');
    expect(screen).toContain('on Ballers HQ, so there');
    expect(screen).toContain('no Eastside Rovers lineup on the app');
    expect(screen).toContain('Regenerate our lineup');
    expect(screen).not.toContain('Regenerate balanced lineup');

    const nobodyConfirmed = {
      ...match,
      players: match.players.map((row) => ({ ...row, rsvp: 'out' as const })),
      lineup: { ...match.lineup, generatedAt: null, revision: 0 },
    };
    const waiting = renderStaticScreen(MatchDetailScreen, {
      api: reviewApi,
      params: { id: match.id },
      pathname: `/match/${match.id}`,
      values: { matchHook: { ...matchHook, match: nobodyConfirmed } },
    });
    expect(waiting).toContain('Nobody from your squad is in yet');
    expect(waiting).not.toContain('Automatic · Place our side');
  });

  it('renders Home\'s off-app next match with the same one-side pitch as match detail', async () => {
    const state = createReviewFixtureState(new Date('2030-03-01T12:00:00.000Z'));
    const reviewApi = createMockApi(state);
    const seeded = state.matches.find((row) => row.slug === 'review-off-app-upcoming')!;
    const match = await reviewApi.getMatch(seeded.id);
    const HomePitchProbe = () => (
      <SquadNextMatch match={match} viewerId={state.currentUserId} onPress={() => {}} />
    );

    const card = renderStaticScreen(HomePitchProbe, { api: reviewApi });

    expect(card).toContain('no Eastside Rovers lineup on the app');
  });

  it('retains the wide Home brief and shares its five-stage timeline', async () => {
    const state = createReviewFixtureState(new Date('2030-03-01T12:00:00.000Z'));
    const reviewApi = createMockApi(state);
    const seeded = state.matches.find((row) => row.slug === 'review-off-app-upcoming')!;
    const loaded = await reviewApi.getMatch(seeded.id);
    const match = { ...loaded, viewer: { ...loaded.viewer, isHost: false } };
    const onRsvpChange = vi.fn();
    const renderCard = (wideHome: boolean) => renderStaticScreen(
      () => <SquadNextMatch
        match={match}
        viewerId={state.currentUserId}
        wideHome={wideHome}
        onPress={() => {}}
        onRsvpChange={onRsvpChange}
      />,
      { api: reviewApi },
    );

    actionSeams.buttons = [];
    const wide = renderCard(true);
    expect(wide).toContain('Next match essentials');
    expect(wide).toContain('NEXT UP');
    expect(wide).toContain('OPEN MAPS');
    expect(wide).toContain('MATCH TIMELINE');
    expect(wide).toContain('ANSWER');
    expect(wide).toContain('CHECK-IN');
    expect(wide).toContain('FULL TIME');
    expect(wide).toContain('RATINGS');
    expect(wide).not.toContain('>KICKOFF<');
    expect(wide).toContain('more to lock');
    expect(actionSeams.buttons.map((button) => button.label)).toEqual(['IN', 'OUT']);
    const stopPropagation = vi.fn();
    actionSeams.buttons.find((button) => button.label === 'OUT')?.onPress?.({ stopPropagation });
    expect(stopPropagation).toHaveBeenCalledOnce();
    expect(onRsvpChange).toHaveBeenCalledWith({ rsvp: 'out' });

    actionSeams.buttons = [];
    const stacked = renderCard(false);
    expect(stacked).not.toContain('Next match essentials');
    expect(stacked).not.toContain('MATCH TIMELINE');
    expect(stacked).toContain('more to lock');
    expect(actionSeams.buttons).toEqual([]);
  });

  it('keeps Home\'s completed-match card free of provisional lineup copy', async () => {
    const state = createReviewFixtureState(new Date('2030-03-01T12:00:00.000Z'));
    const reviewApi = createMockApi(state);
    const seeded = state.matches.find((row) => row.slug === 'review-squad-completed')!;
    const match = await reviewApi.getMatch(seeded.id);
    const HomeRecentProbe = () => <MatchRowCompact match={match} onPress={() => {}} />;

    const card = renderStaticScreen(HomeRecentProbe, { api: reviewApi });

    expect(card).toContain('Completed');
    expect(card).not.toContain('Provisional');
  });

  it('shows the demo opponent rating group and explains its absence without exposing an individual opt-out', async () => {
    const state = createReviewFixtureState(new Date('2030-03-01T12:00:00.000Z'));
    const reviewApi = createMockApi(state);
    const match = state.matches.find((row) => row.slug === 'review-squad-completed')!;
    const detail = await reviewApi.getMatch(match.id);
    const opponent = detail.players.find((player) =>
      player.squadId === detail.awaySquad?.id && player.showAsRatingCandidateToViewer === true)!;
    const render = (loaded: MatchDetail, saved: Record<string, number> = {}) => renderStaticScreen(RateMatchScreen, {
      api: reviewApi,
      params: { id: loaded.id },
      pathname: `/rate/${loaded.id}`,
      state: [loaded, state.currentUserId, saved, null, null, false, {}, null, false],
    });

    const offered = render(detail);
    expect(offered).toContain('Northgate Athletic');
    expect(offered).toContain(opponent.displayName);
    expect(offered).toContain('rating out of 100');
    expect(offered).toContain('placeholder="87"');
    expect(offered).not.toContain('rating out of 10"');
    expect(render(detail, { [opponent.id]: 4.35 })).toContain('Recorded · 87');
    expect(offered).not.toContain('players appear here if they allow cross-squad ratings.');

    const privateOpponent = {
      ...detail,
      players: detail.players.map((player) => player.squadId === detail.awaySquad?.id
        ? { ...player, showAsRatingCandidateToViewer: false }
        : player),
    };
    const withheld = render(privateOpponent);
    expect(withheld).toContain(
      'Northgate Athletic players appear here if they allow cross-squad ratings.',
    );
    expect(withheld).not.toContain(opponent.displayName);
  });

  it('calls the verification rule from the rendered check-in path', async () => {
    checkInSeams.submit = null;
    checkInSeams.skipped = [];
    screenStateSeams.updates = [];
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
    expect(screenStateSeams.updates).toContain(
      'Recorded without a location check — nobody confirmed you were at the venue.',
    );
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

  it('does not announce an OG badge that was already visible before this check-in', async () => {
    checkInSeams.submit = null;
    ogRevealSeams.seenByAccount = {};
    ogRevealSeams.reads = [];
    ogRevealSeams.writes = [];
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
      checkInVerificationSkipped: false,
      players: [{ id: 'player-one', checkedInAt: '2026-09-26T09:52:00.000Z', attendance: 'present' }],
    } as MatchDetail;
    const alreadyVisible = {
      ...player,
      id: 'player-one',
      isFoundingMember: true,
      ogBadgeRevealedAt: '2026-09-26T09:50:00.000Z',
    } as MyProfile;
    const me = vi.fn().mockResolvedValue(alreadyVisible);
    const checkInApi = Object.assign(Object.create(api) as typeof api, {
      checkIn: async () => checkedIn,
      me,
    });
    const push = vi.fn();
    const originalPush = staticRouter.push;
    staticRouter.push = push as unknown as typeof staticRouter.push;
    try {
      renderStaticScreen(CheckInScreen, {
        api: checkInApi,
        params: { id: 'match-one' },
        pathname: '/check-in/match-one',
        state: [match, false, false, null, false, null, null],
      });
      await (checkInSeams.submit as unknown as () => Promise<void>)();
      await vi.waitFor(() => expect(me).toHaveBeenCalledTimes(2));

      expect(push).not.toHaveBeenCalled();
      expect(ogRevealSeams.writes).toEqual([]);
    } finally {
      staticRouter.push = originalPush;
    }
  });

  it('announces only the check-in that changes the viewer from hidden to visible', async () => {
    checkInSeams.submit = null;
    ogRevealSeams.seenByAccount = {};
    ogRevealSeams.reads = [];
    ogRevealSeams.writes = [];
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
      checkInVerificationSkipped: false,
      players: [{ id: 'player-one', checkedInAt: '2026-09-26T09:52:00.000Z', attendance: 'present' }],
    } as MatchDetail;
    const before = {
      ...player,
      id: 'player-one',
      isFoundingMember: true,
      ogBadgeRevealedAt: null,
    } as MyProfile;
    const after = {
      ...before,
      ogBadgeRevealedAt: '2026-09-26T09:52:00.000Z',
    } as MyProfile;
    const me = vi.fn().mockResolvedValueOnce(before).mockResolvedValueOnce(after);
    const checkInApi = Object.assign(Object.create(api) as typeof api, {
      checkIn: async () => checkedIn,
      me,
    });
    const push = vi.fn();
    const originalPush = staticRouter.push;
    staticRouter.push = push as unknown as typeof staticRouter.push;
    try {
      renderStaticScreen(CheckInScreen, {
        api: checkInApi,
        params: { id: 'match-one' },
        pathname: '/check-in/match-one',
        state: [match, false, false, null, false, null, null],
      });
      await (checkInSeams.submit as unknown as () => Promise<void>)();
      await vi.waitFor(() => expect(push).toHaveBeenCalledWith('/og-badge-reveal'));

      expect(ogRevealSeams.writes).toEqual([
        ['player-one', '2026-09-26T09:52:00.000Z'],
      ]);
    } finally {
      staticRouter.push = originalPush;
    }
  });

  it('renders player safety actions with the resolved block state', () => {
    layoutSeams.wide = false;
    const markup = renderStaticScreen(PlayerProfileScreen, {
      api,
      params: { id: player.id },
      pathname: `/player/${player.id}`,
      state: [player, null, false, false, 'viewer-other', 'blocked'],
    });

    expect(markup).toContain('PLAYER_SAFETY_ACTIONS:blocked');
  });

  it('hides player safety actions from the signed-in player on narrow and wide layouts', () => {
    const render = () => renderStaticScreen(PlayerProfileScreen, {
      api,
      params: { id: player.id },
      pathname: `/player/${player.id}`,
      state: [player, null, false, false, player.id, 'clear'],
    });

    layoutSeams.wide = false;
    expect(render()).not.toContain('PLAYER_SAFETY_ACTIONS');
    layoutSeams.wide = true;
    expect(render()).not.toContain('PLAYER_SAFETY_ACTIONS');
    layoutSeams.wide = false;
  });

  it('moves a player card record into one wide context rail and preserves the narrow card', () => {
    const loaded = {
      ...player,
      snapHandle: 'ada.keeps',
      socialPlatform: 'snapchat' as const,
      matchesPlayed: 8,
      showRate: 0.875,
      punctualityMinutes: 4,
    } as PlayerSummary;
    const render = () => renderStaticScreen(PlayerProfileScreen, {
      api,
      params: { id: loaded.id },
      pathname: `/player/${loaded.id}`,
      state: [loaded, null, false, false, 'viewer-other', 'clear'],
    });

    layoutSeams.wide = false;
    const narrow = render();
    expect(narrow).not.toContain('aria-label="Player context"');
    expect(narrow).toContain('Matches played');
    expect(narrow).toContain('ada.keeps');

    layoutSeams.wide = true;
    const wide = render();
    layoutSeams.wide = false;
    expect(wide).toContain('aria-label="Player context"');
    expect(wide.match(/Matches played/g)).toHaveLength(1);
    expect(wide.match(/ada\.keeps/g)).toHaveLength(1);
    expect(wide).toContain('PLAYER_SAFETY_ACTIONS:clear');
  });

  it('keeps rating controls in the main column and adds one wide match summary', async () => {
    const state = createReviewFixtureState(new Date('2030-03-01T12:00:00.000Z'));
    const reviewApi = createMockApi(state);
    const seeded = state.matches.find((row) => row.slug === 'review-squad-completed')!;
    const detail = await reviewApi.getMatch(seeded.id);
    const render = () => renderStaticScreen(RateMatchScreen, {
      api: reviewApi,
      params: { id: detail.id },
      pathname: `/rate/${detail.id}`,
      state: [detail, state.currentUserId, {}, null, null, false, {}, null, false],
    });

    layoutSeams.wide = false;
    expect(render()).not.toContain('aria-label="Rating match context"');

    layoutSeams.wide = true;
    const wide = render();
    layoutSeams.wide = false;
    expect(wide).toContain('aria-label="Rating match context"');
    expect(wide).toContain(detail.venue.name);
    expect(wide).toContain('Today&#x27;s ratings');
    expect(wide).toContain('aria-label="All ratings saved"');
  });
});
