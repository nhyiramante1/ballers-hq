import type { MatchDetail, MatchSummary, MyProfile } from '@campus-ball/shared/contract';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { createRevealedMatchApi } from './fixtures/revealed-match';

const seams = vi.hoisted(() => ({ seen: false as boolean | null, markSeen: vi.fn(), matches: [] as MatchDetail[], viewer: null as MyProfile | null, wide: false, push: vi.fn(), buttons: [] as { label: string; onPress: () => void }[] }));
vi.mock('@/hooks/use-reveal-seen', () => ({ useRevealSeen: () => seams.seen }));
vi.mock('@/lib/reveal-seen-store', () => ({ markRevealSeen: seams.markSeen }));
vi.mock('@/dev/home-implementation-preview', () => ({ HomeImplementationPreview: ({ children }: { children: import('react').ReactNode }) => children }));
vi.mock('expo-router', () => ({ router: { push: seams.push }, useFocusEffect: vi.fn() }));
vi.mock('expo-symbols', () => ({ SymbolView: () => null }));
vi.mock('expo-image', () => ({ Image: () => null }));
vi.mock('@/providers/app-mode-provider', () => ({ useAppMode: () => ({ appMode: 'playing' }) }));
vi.mock('@/components/match/home-check-in-call', async () => {
  const { checkInPrompt } = await import('@/view-models/check-in-prompt');
  return { HomeCheckInCall: ({ match }: { match: MatchDetail }) => checkInPrompt(match, new Date()) ? 'open-check-in-marker' : null };
});
vi.mock('@/components/ui/loading-ball', () => ({ CenteredLoadingScreen: () => null }));
vi.mock('@/components/ui/pull-indicator', () => ({ PullIndicator: () => null }));
vi.mock('@/components/ui/how-it-works', () => ({ HowItWorks: () => null }));
vi.mock('@/components/ui/new-player-guide', () => ({ NewPlayerGuide: () => null }));
/**
 * #279 fix 1: the shape the real hook now hands Home — **summaries**, plus full detail only for the
 * ids `homeDetailIds` picks. Handing the screen full details as `matches`, as this did, would hide
 * any field Home reads that a summary lacks; stripping to the summary schema's keys keeps every
 * case here honest about what production renders from.
 */
vi.mock('@/hooks/use-matches', async () => {
  const { matchSummarySchema } = await import('@campus-ball/shared/contract');
  const { homeDetailIds } = await import('@/view-models/home-details');
  const summaryKeys = Object.keys(matchSummarySchema.shape);
  return { useMatches: () => {
    const matches = seams.matches.map((match) => Object.fromEntries(summaryKeys
      .filter((key) => key in match).map((key) => [key, (match as Record<string, unknown>)[key]]))) as MatchSummary[];
    const details = new Map(homeDetailIds(matches, new Date())
      .map((id) => [id, seams.matches.find((match) => match.id === id) as MatchDetail]));
    return { matches, details, ensureDetails: vi.fn(), viewer: seams.viewer, viewerId: seams.viewer?.id,
      loading: false, error: null, refresh: vi.fn(), setRsvp: vi.fn() };
  } };
});
vi.mock('@/hooks/use-wide-web-layout', () => ({ useWideWebLayout: () => seams.wide }));
vi.mock('@/hooks/use-pull-to-refresh', () => ({ usePullToRefresh: () => ({ scrollProps: {}, stage: 'idle' }) }));
vi.mock('@/providers/experience-mode-provider', () => ({ useExperienceMode: () => ({ browseAsGuest: vi.fn() }) }));
vi.mock('@/components/ui/screen', () => ({ Screen: ({ children, wideContext, leadingControl }: { children: import('react').ReactNode; wideContext?: import('react').ReactNode; leadingControl?: import('react').ReactNode }) => <>{leadingControl}{seams.wide && wideContext}{children}</> }));
vi.mock('@/components/home/home-result-banner', async () => {
  const { MatchRatingCard } = await import('@/components/rating/match-rating-card');
  return { HomeResultBanner: ({ match, timeline, showRatingCard }: { match: MatchDetail; timeline?: import('react').ReactNode; showRatingCard?: boolean }) => <>{showRatingCard !== false && <MatchRatingCard match={match} />}result-banner-marker{`result-for-${match.id}`}{timeline}result-actions-marker</> };
});
vi.mock('@/components/match/share-match-button', () => ({ ShareMatchButton: ({ match }: { match: MatchDetail }) => `share-current-${match.id}` }));
vi.mock('@/components/home/home-wide-context', () => ({ HomeWideContext: () => null }));
vi.mock('@/components/home/your-run-card', () => ({ YourRunCard: () => null }));
vi.mock('@/components/organiser/fixtures-home', () => ({ FixturesHome: () => null }));
vi.mock('@/components/squad/squad-next-match', () => ({ SquadNextMatch: ({ showTimeline }: { showTimeline?: boolean }) => showTimeline ? 'upcoming-marker-with-timeline' : 'upcoming-marker' }));
vi.mock('@/components/ui/match-row-compact', () => ({ MatchRowCompact: () => null }));
vi.mock('@/components/ui/action-button', () => ({ ActionButton: (props: { label: string; onPress: () => void }) => { seams.buttons.push(props); return props.label; } }));
vi.mock('@/components/ui/corner-action-button', () => ({ CornerActionButton: (props: { label: string; onPress: () => void }) => {
  seams.buttons.push(props); return props.label;
} }));
import { HomeScreen } from '@/app/(tabs)/index';

let match: MatchDetail;
beforeAll(async () => {
  const api = createRevealedMatchApi(new Date('2026-10-15T12:00:00Z'));
  [match] = await api.listMatches();
  seams.viewer = await api.me();
});
afterEach(() => { vi.useRealTimers(); });
beforeEach(() => { seams.seen = false; seams.markSeen.mockClear(); });

function render(nonPlayer = false, extra: Partial<MatchDetail> = {}, upcoming = false) {
  const revealed: MatchDetail = { ...match, ...extra, ratingsRevealedAt: new Date().toISOString(),
    ...(nonPlayer ? { ratingReceived: null, viewer: { ...match.viewer, attendance: 'unknown' } } : {}),
    mvpResult: { status: 'revealed', contests: [{ squad: null, outcome: { status: 'awarded', winners: [{ playerId: 'mvp', userId: 'mvp-user', displayName: 'Match winner', avatarUrl: null }] } }] },
  };
  seams.matches = [revealed, ...(upcoming ? [{ ...match, id: 'upcoming', status: 'filling' as const, ratingsRevealedAt: null, kickoffAt: new Date(Date.now() + 86400000).toISOString() }] : [])];
  seams.buttons = [];
  return renderToStaticMarkup(<HomeScreen />);
}

describe('actual Home after reveal', () => {
  it('keeps feedback below the empty Home content too', () => {
    seams.matches = [];
    const html = renderToStaticMarkup(<HomeScreen />);
    expect(html.indexOf('home-feedback')).toBeGreaterThan(html.indexOf('No matches upcoming'));
    expect(html).toContain('Something off or missing?');
  });

  it.each([false, true])('keeps feedback after match content (wide: %s)', wide => {
    seams.wide = wide;
    const html = render(false, {}, true);
    expect(html).toContain('Something off or missing?');
    expect(html.match(/data-testid="home-feedback"/g)).toHaveLength(1);
    expect(html.indexOf('home-feedback')).toBeGreaterThan(html.indexOf('result-actions-marker'));
    expect(html.indexOf('home-feedback')).toBeGreaterThan(html.indexOf('upcoming-marker'));
  });

  it('keeps the brand, player name and working New match action together in the shared header', () => {
    const html = render();
    expect(html).toContain('home-header');
    expect(html).toContain('BALLERS HQ');
    expect(html).toContain(seams.viewer!.nickname!);
    seams.push.mockClear();
    seams.buttons.find(button => button.label === 'NEW MATCH')!.onPress();
    expect(seams.push).toHaveBeenCalledWith('/create');
    expect(html.indexOf('home-header')).toBeLessThan(html.indexOf('result-banner-marker'));
  });
  it.each([false, true])('offers a non-playing squad member the rate prompt (wide %s)', wide => {
    seams.wide = wide;
    seams.matches = [{ ...match, status: 'completed', ratingsRevealedAt: null,
      kickoffAt: new Date(Date.now() - 2 * 3600000).toISOString(),
      endedAt: new Date(Date.now() - 3600000).toISOString(), ratingReceived: null,
      viewer: { ...match.viewer, canRate: true, hasRatedTeammates: false, hasVotedMvp: false,
        hasRatingCandidates: true, hasCheckedIn: false, attendance: 'unknown', rsvp: null, ratingsGiven: [] },
    }];
    const html = renderToStaticMarkup(<HomeScreen />);
    expect(html).toContain('match-rating-card');
    expect(html).toContain('Rate your teammates from');
    expect(html).not.toContain('Your rating is in');
  });
  it.each([false, true])('keeps unseen reveal below the current match and before one result card (wide: %s)', wide => {
    seams.wide = wide;
    const html = render(false, {}, true);
    expect(html.indexOf('Your rating is in')).toBeLessThan(html.indexOf('result-banner-marker'));
    expect(html.indexOf('See ratings')).toBeLessThan(html.indexOf('result-banner-marker'));
    expect(html.indexOf('upcoming-marker')).toBeLessThan(html.indexOf('See ratings'));
    expect(html.indexOf('upcoming-marker')).toBeLessThan(html.indexOf('result-banner-marker'));
    for (const text of ['74', 'From 4 teammates', 'Match winner']) expect(html).toContain(text);
    expect(html).not.toContain('/ 10');
    expect(html.match(/result-banner-marker/g)).toHaveLength(1);
    expect(html).not.toContain('Preview reveal designs');
    seams.buttons.find(button => button.label === 'See ratings')!.onPress();
    expect(seams.markSeen).toHaveBeenCalledWith(seams.viewer!.id, match.id);
    expect(seams.push).toHaveBeenCalledWith(`/match/${match.id}?from=ratings`);
  });
  it.each([false, true])('gives non-players a podium action without a personal figure (wide: %s)', wide => {
    seams.wide = wide;
    const html = render(true);
    expect(html).toContain('Results are out');
    expect(html).toContain('See the podium');
    expect(html).not.toContain('Your rating is in');
    expect(html).not.toContain('From 4 teammates');
    expect(html.indexOf('See the podium')).toBeLessThan(html.indexOf('result-banner-marker'));
    expect(html.match(/result-banner-marker/g)).toHaveLength(1);
    expect(html).not.toContain('upcoming-marker');
  });
  it.each([false, true])('shows one result without an upcoming match for a player (wide: %s)', wide => {
    seams.wide = wide;
    const html = render();
    expect(html).toContain('See ratings');
    expect(html.match(/result-banner-marker/g)).toHaveLength(1);
    expect(html).not.toContain('upcoming-marker');
  });
  it('shows insufficient-raters copy and the MVP without exposing a personal score', () => {
    const html = render(false, { ratingReceived: { status: 'not_enough' }, viewer: { ...match.viewer, ratingsReceivedCount: 2 } });
    expect(html).toContain('Not enough teammates rated you this time (2 of 3 needed)');
    expect(html).toContain('Match winner');
    expect(html).not.toContain('>74<');
  });
  it('hides the notice at expiry but keeps the result poster', () => {
    vi.useFakeTimers();
    const now = Date.now();
    vi.setSystemTime(new Date(now));
    render();
    vi.setSystemTime(new Date(now + 48 * 60 * 60_000));
    const html = renderToStaticMarkup(<HomeScreen />);
    expect(html).not.toContain('Your rating is in');
    expect(html).toContain('result-banner-marker');
  });
  it.each([false, true])('retains the finished timeline while ratings are pending (upcoming: %s)', upcoming => {
    render(false, {}, upcoming);
    seams.matches[0] = { ...seams.matches[0], status: 'completed', ratingsRevealedAt: null, endedAt: new Date(Date.now() - 3600000).toISOString(),
      ratingReceived: { status: 'pending' }, mvpResult: { status: 'pending' }, viewer: { ...seams.matches[0].viewer, canRate: true, hasRatedTeammates: false } };
    const html = renderToStaticMarkup(<HomeScreen />);
    expect(html).toContain(`match-timeline-${match.id}`);
    expect(html).toContain('RATINGS, current stage, Rate teammates');
    expect(html.indexOf('result-banner-marker')).toBeLessThan(html.indexOf('MATCH TIMELINE'));
    expect(html.indexOf('MATCH TIMELINE')).toBeLessThan(html.indexOf('result-actions-marker'));
    expect(html.match(new RegExp(`match-timeline-${match.id}`, 'g'))).toHaveLength(1);
    if (upcoming) {
      expect(html).toContain('upcoming-marker-with-timeline');
      expect(html.indexOf('upcoming-marker')).toBeLessThan(html.indexOf('MATCH TIMELINE'));
    }
  });
  it.each([false, true])('keeps current match actions before previous-match artwork/actions (wide: %s)', wide => {
    seams.wide = wide;
    const html = render(false, {}, true);
    expect(html).toContain('share-current-upcoming');
    expect(html.indexOf('upcoming-marker')).toBeLessThan(html.indexOf('View match'));
    expect(html.indexOf('View match')).toBeLessThan(html.indexOf('share-current-upcoming'));
    expect(html.indexOf('share-current-upcoming')).toBeLessThan(html.indexOf('result-banner-marker'));
    seams.buttons.find(button => button.label === 'View match')!.onPress();
    expect(seams.push).toHaveBeenCalledWith('/match/upcoming');
  });
});

describe('#268 one latest result, independent of the reveal', () => {
  it.each([false, true])('keeps the newer played game while an older rating reveal is visible (wide %s)', wide => {
    seams.wide = wide;
    const now = Date.now();
    const older = { ...match, id: 'older-reveal', endedAt: new Date(now - 86400000).toISOString(), ratingsRevealedAt: new Date(now - 1000).toISOString() };
    const latest = { ...match, id: 'latest-played', status: 'completed' as const, endedAt: new Date(now - 3600000).toISOString(), ratingsRevealedAt: null };
    seams.matches = [older, latest];
    const html = renderToStaticMarkup(<HomeScreen />);
    expect(html.match(/result-banner-marker/g)).toHaveLength(1);
    expect(html).toContain('result-for-latest-played');
    expect(html).not.toContain('result-for-older-reveal');
    expect(html).toContain('Your rating is in');
    expect(html).toContain('home-history-older-reveal');
    expect(html).not.toContain('home-history-latest-played');
  });
  it.each([false, true])('suppresses all result and rating prompts when nobody played (wide %s)', wide => {
    seams.wide = wide;
    seams.matches = [{ ...match, endedAt: new Date(Date.now() - 3600000).toISOString(), ratingsRevealedAt: new Date().toISOString(),
      // #279 fix 1: `attended` zeroed with `checkedIn` — both count the roster below, so keeping the
      // base match's value would describe an attendee nobody on the roster is. Assertions unchanged.
      counts: { ...match.counts, confirmed: 2, checkedIn: 0, attended: 0 },
      players: match.players.slice(0, 2).map(p => ({ ...p, checkedInAt: null, attendance: 'no_show' })),
      viewer: { ...match.viewer, attendance: 'no_show', canRate: true, hasRatedTeammates: false },
    }];
    const html = renderToStaticMarkup(<HomeScreen />);
    for (const text of ['result-banner-marker', 'Your rating is in', 'Results are out', 'See the podium', 'Rate players']) expect(html).not.toContain(text);
    expect(html).toContain(`home-history-${match.id}`);
  });
});

it.each([false, true])('does not show an older rating prompt when latest played is closed (wide %s)', wide => {
  seams.wide = wide;
  const latest = { ...match, id: 'latest-closed', status: 'completed' as const,
    kickoffAt: new Date(Date.now() - 3 * 3600000).toISOString(), endedAt: new Date(Date.now() - 3600000).toISOString(),
    viewer: { ...match.viewer, canRate: false } };
  const older = { ...match, id: 'older-open', status: 'completed' as const,
    kickoffAt: new Date(Date.now() - 10 * 3600000).toISOString(), endedAt: new Date(Date.now() - 8 * 3600000).toISOString(),
    viewer: { ...match.viewer, canRate: true, hasRatedTeammates: false, ratingsGiven: [] } };
  seams.matches = [older, latest];
  const html = renderToStaticMarkup(<HomeScreen />);
  expect(html).toContain('result-for-latest-closed');
  expect(html).not.toContain('result-for-older-open');
  expect(html).not.toContain('match-rating-card');
});

it.each([false, true])('promotes the only unrated card above the current match (wide %s)', wide => {
  seams.wide = wide;
  render(false, { viewer: { ...match.viewer, canRate: true, hasRatingCandidates: true, hasRatedTeammates: false, hasVotedMvp: false } }, true);
  const html = renderToStaticMarkup(<HomeScreen />);
  expect(html).not.toContain('home-rate-prompt');
  expect(html).toContain('match-rating-card');
  expect(html.indexOf('match-rating-card')).toBeLessThan(html.indexOf('upcoming-marker'));
  expect(html.match(/match-rating-card/g)).toHaveLength(1);
  expect(html.indexOf('match-rating-card')).toBeLessThan(html.indexOf('result-banner-marker'));
  expect(html).toContain('Rate players');
});

it.each([false, true])('keeps seen reveals below latest played and directly above Recent (wide %s)', wide => {
  seams.wide = wide;
  seams.seen = true;
  render(false, {}, true);
  seams.matches.push({ ...match, id: 'older-history' });
  const html = renderToStaticMarkup(<HomeScreen />);
  expect(html.indexOf('upcoming-marker')).toBeLessThan(html.indexOf('result-banner-marker'));
  expect(html.indexOf('result-actions-marker')).toBeLessThan(html.indexOf('home-reveal-notice'));
  expect(html.indexOf('home-reveal-notice')).toBeLessThan(html.indexOf('home-history-older-history'));
  expect(html.match(/home-reveal-notice/g)).toHaveLength(1);
});

it.each([false, true])('automatically lowers an unseen reveal once a newer match kicks off (wide %s)', wide => {
  seams.wide = wide;
  render(false, { kickoffAt: new Date(Date.now() - 3 * 86400000).toISOString() }, true);
  seams.matches[1] = { ...seams.matches[1], status: 'live', kickoffAt: new Date(Date.now() - 1000).toISOString() };
  const html = renderToStaticMarkup(<HomeScreen />);
  expect(html.indexOf('result-actions-marker')).toBeLessThan(html.indexOf('home-reveal-notice'));
  expect(html).toContain('Your rating is in');
});

it('does not flash a previously seen reveal while storage is loading', () => {
  seams.seen = null;
  const html = render(false, {}, true);
  expect(html).not.toContain('home-reveal-notice');
  expect(html).toContain('result-banner-marker');
});

it.each([false, true])('keeps rated and new-player rating cards below the current match (wide %s)', wide => {
  seams.wide = wide;
  render(false, { viewer: { ...match.viewer, canRate: true, hasRatedTeammates: true, newPlayersToRate: 1 } }, true);
  const html = renderToStaticMarkup(<HomeScreen />);
  expect(html.indexOf('upcoming-marker')).toBeLessThan(html.indexOf('match-rating-card'));
  expect(html.match(/match-rating-card/g)).toHaveLength(1);
  expect(html).toContain('Rate new players');
});

it.each([false, true])('orders open check-in, unrated card, then current match without a duplicate (wide %s)', wide => {
  seams.wide = wide;
  render(false, { viewer: { ...match.viewer, canRate: true, hasRatedTeammates: false, ratingsGiven: [] } }, true);
  seams.matches[1] = { ...seams.matches[1], status: 'locked', kickoffAt: new Date(Date.now() + 10 * 60000).toISOString(), endedAt: null,
    viewer: { ...seams.matches[1].viewer, rsvp: 'in', hasCheckedIn: false } };
  const html = renderToStaticMarkup(<HomeScreen />);
  expect(html).toContain('open-check-in-marker');
  expect(html.indexOf('open-check-in-marker')).toBeLessThan(html.indexOf('match-rating-card'));
  expect(html.indexOf('match-rating-card')).toBeLessThan(html.indexOf('upcoming-marker'));
  expect(html.match(/match-rating-card/g)).toHaveLength(1);
});
