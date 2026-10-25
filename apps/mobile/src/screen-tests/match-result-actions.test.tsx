/**
 * The result actions are proved on the composed match screen for both chairs. The screen consumes
 * server-stated capabilities; changing viewer identity alone must not invent an action.
 */
/// <reference types="node" />
import type { MatchDetail, MatchResult } from '@campus-ball/shared';
import { createMockApi, createReviewFixtureState, FIXTURE_ANCHOR } from '@campus-ball/shared/mock';
import { describe, expect, it, vi } from 'vitest';
import { gameTeamFixture } from './fixtures/team-of-the-game';

const seams = vi.hoisted(() => ({
  buttons: [] as Record<string, unknown>[],
  match: null as unknown,
  report: vi.fn(),
  dispute: vi.fn(),
  withdraw: vi.fn(),
  recap: [] as Record<string, unknown>[],
  push: vi.fn(),
  wide: false,
  from: undefined as string | undefined,
  viewerId: null as string | null,
  visual: false,
  mode: 'dark' as 'dark' | 'light',
  dialogs: [] as import('@/components/ui/alert-dialog').AlertDialogProps[],
  endMatch: vi.fn(),
  setConfirmation: vi.fn(),
  captureEffects: false,
  effects: [] as (() => void | (() => void))[],
}));

// State seeding proves the dialog composition; callbacks below prove the two-step action.
vi.mock('react', async importOriginal => {
  const actual = await importOriginal<typeof import('react')>();
  const { takeStaticScreenState } = await import('@/test-support/static-screen-state');
  const useState = ((initial: unknown) => {
    const next = takeStaticScreenState();
    return next.overridden ? [next.value, seams.setConfirmation] : actual.useState(initial);
  }) as typeof actual.useState;
  const useEffect: typeof actual.useEffect = (effect, deps) => {
    if (seams.captureEffects) seams.effects.push(effect);
    actual.useEffect(effect, deps);
  };
  return { ...actual, useState, useEffect };
});
const { passThrough, sectionThrough, nothing } = vi.hoisted(() => ({
  passThrough: ({ children }: { children?: unknown }) => children ?? null,
  sectionThrough: ({ children, trailing, title }: { children?: unknown; trailing?: unknown; title?: string | null }) => [title, trailing, children],
  nothing: () => null,
}));

vi.mock('expo-image', () => ({ Image: nothing }));
vi.mock('@/components/ui/avatar', () => ({ Avatar: nothing }));
vi.mock('@/components/ui/loading-ball', () => ({
  LoadingBall: ({ label }: { label: string }) => label,
  CenteredLoadingScreen: ({ label }: { label: string }) => label,
}));
vi.mock('expo-symbols', () => ({ SymbolView: nothing }));
vi.mock('expo-router', () => ({
  router: { push: seams.push, replace: vi.fn(), back: vi.fn() },
  useLocalSearchParams: () => ({ id: 'match', from: seams.from }),
  useFocusEffect: vi.fn(),
}));
vi.mock('@/components/ui/screen', async importOriginal => {
  const actual = await importOriginal<typeof import('@/components/ui/screen')>();
  return { Screen: (props: Parameters<typeof actual.Screen>[0]) => seams.visual
    ? actual.Screen(props) : [props.children, props.wideContext] };
});
vi.mock('@/components/ui/section', async importOriginal => {
  const actual = await importOriginal<typeof import('@/components/ui/section')>();
  return { Section: (props: Parameters<typeof actual.Section>[0]) => seams.visual ? actual.Section(props) : sectionThrough(props) };
});
vi.mock('@/components/themed-text', async importOriginal => {
  const actual = await importOriginal<typeof import('@/components/themed-text')>();
  return { ThemedText: (props: Parameters<typeof actual.ThemedText>[0]) => seams.visual ? actual.ThemedText(props) : passThrough(props) };
});
vi.mock('@/components/ui/action-button', async importOriginal => {
  const actual = await importOriginal<typeof import('@/components/ui/action-button')>();
  return { ActionButton: (props: Parameters<typeof actual.ActionButton>[0]) => {
    seams.buttons.push({ ...props }); return seams.visual ? actual.ActionButton(props) : null;
  } };
});
vi.mock('@/providers/experience-mode-provider', () => ({ useExperienceMode: () => ({ mode: 'real', returnToChoices: vi.fn() }) }));
vi.mock('@/providers/theme-preference-provider', () => ({ useThemePreference: () => ({ ready: true, persists: false }) }));
vi.mock('@/hooks/wide-tab-bar-context', () => ({ useWideTabBarOwnsTheme: () => false }));
vi.mock('@/components/update-ready-banner', () => ({ UpdateReadyBanner: nothing }));
vi.mock('@/components/ui/theme-toggle', () => ({ ThemeToggle: nothing }));
vi.mock('@/components/match/add-player-control', () => ({ AddPlayerControl: nothing }));
vi.mock('@/components/lineup/angled-formation-pitch', () => ({ AngledFormationPitch: nothing }));
vi.mock('@/components/lineup/formation-pitch', () => ({ FormationPitch: () => 'lineup-pitch-proof' }));
vi.mock('@/components/match/match-lock-progress', () => ({ MatchLockProgress: nothing }));
vi.mock('@/components/match/attendance-row', async importOriginal => {
  const actual = await importOriginal<typeof import('@/components/match/attendance-row')>();
  return { AttendanceRow: (props: Parameters<typeof actual.AttendanceRow>[0]) => {
    seams.recap.push(props); return actual.AttendanceRow(props);
  } };
});
vi.mock('@/hooks/use-wide-web-layout', () => ({ useWideWebLayout: () => seams.wide }));
vi.mock('@/components/match/roster-row', () => ({ RosterRow: nothing }));
vi.mock('@/components/match/rsvp-control', () => ({ RsvpControl: nothing }));
vi.mock('@/components/match/share-match-button', () => ({ ShareMatchButton: nothing }));
vi.mock('@/components/ui/back-button', () => ({ BackButton: nothing }));
vi.mock('@/components/ui/alert-dialog', () => ({ AlertDialog: (props: import('@/components/ui/alert-dialog').AlertDialogProps) => {
  seams.dialogs.push(props); return null;
} }));
vi.mock('@/components/ui/status-pill', () => ({ StatusPill: nothing }));
vi.mock('@/components/match/matchup-strip', () => ({ MatchupStrip: nothing }));
vi.mock('@/components/match/role-row', () => ({ RoleRow: nothing, roleClaimantAvatarUrl: () => null }));
vi.mock('@/hooks/use-theme', async () => {
  const { Colors } = await import('@/constants/theme');
  return { useTheme: () => Colors[seams.mode] };
});
vi.mock('@/hooks/use-blocked-ids', () => ({ useBlockedIds: () => ({ state: 'known', ids: new Set() }) }));
vi.mock('@/hooks/use-match-api', () => ({ useMatchApi: () => ({ listSquadMembers: vi.fn() }) }));
vi.mock('@/hooks/use-match', () => ({
  useMatch: () => new Proxy({
    match: seams.match,
    viewerId: seams.viewerId,
    loading: false,
    pending: false,
    error: null,
    endMatch: seams.endMatch,
    reportMatchResult: seams.report,
    disputeMatchResult: seams.dispute,
    withdrawMatchResultDispute: seams.withdraw,
  }, { get: (target, key) => (key in target ? target[key as keyof typeof target] : key === 'then' ? undefined : vi.fn()) }),
}));

import { renderStaticScreen, USE_INITIAL_SCREEN_STATE } from '@/test-support/screen-render';
const MatchScreen = (await import('@/app/match/[id]')).default;

async function baseMatch(): Promise<MatchDetail> {
  const state = createReviewFixtureState(FIXTURE_ANCHOR);
  return createMockApi(state).getMatchBySlug('review-squad-upcoming');
}

function withResult(match: MatchDetail, result: MatchResult, capabilities: Partial<MatchDetail['viewer']>) {
  return {
    ...match,
    status: 'completed',
    result,
    viewer: {
      ...match.viewer,
      canReportResult: false,
      canCorrectResult: false,
      canDisputeResult: false,
      canWithdrawResultDispute: false,
      ...capabilities,
    },
  } as MatchDetail;
}

function render(match: MatchDetail, confirmingFullTime = false, clock?: Date) {
  seams.match = match;
  seams.buttons.length = 0;
  seams.report.mockClear();
  seams.dispute.mockClear();
  seams.withdraw.mockClear();
  seams.recap.length = 0;
  seams.push.mockClear();
  seams.dialogs.length = 0;
  seams.endMatch.mockClear();
  seams.setConfirmation.mockClear();
  const state: unknown[] = Array.from({ length: clock ? 15 : 3 }, () => USE_INITIAL_SCREEN_STATE);
  state[2] = confirmingFullTime;
  if (clock) state[14] = clock;
  const markup = renderStaticScreen(MatchScreen, { api: createMockApi(), params: { id: match.id }, state });
  const button = (label: string) => seams.buttons.find((candidate) => candidate.label === label);
  return { markup, button };
}

const report = (status: MatchResult['status'], revision: number): MatchResult => ({
  status,
  reportClosesAt: '2026-09-17T11:30:00.000Z',
  revision,
  outcome: 'home_win',
  homeScore: 2,
  awayScore: 1,
  reportedAt: '2026-09-14T12:00:00.000Z',
  challengeClosesAt: '2026-09-17T12:00:00.000Z',
});

describe('CV-187 result actions on the real match screen', () => {
  it('crosses the threshold on the existing 30-second clock and cleans it up', async () => {
    const base = await baseMatch();
    const match: MatchDetail = { ...base, status: 'locked', endedAt: null,
      kickoffAt: '2026-10-24T18:00:00Z', viewer: { ...base.viewer, canEndMatch: true } };
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-24T19:59:30Z'));
    seams.captureEffects = true; seams.effects.length = 0;
    let cleanup: void | (() => void) = undefined;
    try {
      expect(render(match, false, new Date()).button('Full time')?.tone).toBe('secondary');
      // The match screen registers its clock before rendering child components.
      const effect = seams.effects[0];
      if (!effect) throw new Error('Missing match clock effect');
      cleanup = effect();
      expect(vi.getTimerCount()).toBe(1);
      vi.advanceTimersByTime(30_000);
      expect(seams.setConfirmation).toHaveBeenCalledWith(new Date('2026-10-24T20:00:00Z'));
      // Feed the clock's state update back into the same loaded match, without a fetch.
      expect(render(match, false, new Date()).button('Full time')?.tone).toBe('warning');
      cleanup?.(); cleanup = undefined;
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      cleanup?.(); seams.captureEffects = false; vi.useRealTimers();
    }
  });
  it.each([false, true])('promotes one amber Full time above check-in/status only at two hours (wide=%s)', async wide => {
    seams.wide = wide;
    const base = await baseMatch();
    const kickoff = Date.now() - 2 * 60 * 60 * 1000;
    const match: MatchDetail = { ...base, status: 'locked', endedAt: null, durationMin: 180,
      kickoffAt: new Date(kickoff).toISOString(),
      viewer: { ...base.viewer, rsvp: 'in', hasCheckedIn: false, canEndMatch: true } };
    try {
      for (const promoted of [false, true]) {
        const view = render({ ...match, kickoffAt: new Date(kickoff + (promoted ? 0 : 60_000)).toISOString() });
        expect(seams.buttons.filter(button => button.label === 'Full time')).toHaveLength(1);
        expect(view.button('Full time')?.tone).toBe(promoted ? 'warning' : 'secondary');
        const press = view.button('Full time')?.onPress;
        if (typeof press !== 'function') throw new Error('Missing Full time action');
        press();
        expect(seams.setConfirmation).toHaveBeenCalledWith(true);
        expect(seams.endMatch).not.toHaveBeenCalled();
        const control = view.markup.indexOf(promoted ? 'Still playing?' : 'Match control');
        const checkIn = view.markup.indexOf('Check in at');
        expect(control).toBeGreaterThan(-1);
        expect(checkIn).toBeGreaterThan(-1);
        if (promoted) expect(control).toBeLessThan(checkIn);
        else expect(control).toBeGreaterThan(checkIn);
        if (wide) {
          const status = view.markup.indexOf('Match status');
          expect(status).toBeGreaterThan(-1);
          if (promoted) expect(control).toBeLessThan(status);
          else expect(control).toBeGreaterThan(status);
        }
      }
      expect(render({ ...match, viewer: { ...match.viewer, canEndMatch: false } }).button('Full time')).toBeUndefined();
      expect(render({ ...match, endedAt: new Date().toISOString() }).button('Full time')).toBeUndefined();
      render(match, true);
      const dialog = seams.dialogs.find(item => item.title === 'End the match now?');
      expect(dialog?.message).toBe('Ratings open right away.');
      expect(seams.endMatch).not.toHaveBeenCalled();
      dialog?.actions?.find(action => action.label === 'Full time')?.onPress();
      expect(seams.endMatch).toHaveBeenCalledOnce();
    } finally { seams.wide = false; }
  });

  it.each(['light', 'dark'] as const)('renders before/after Full time with production components (%s)', async mode => {
    const base = await baseMatch();
    seams.visual = true; seams.mode = mode;
    try {
      for (const promoted of [false, true]) {
        const match: MatchDetail = { ...base, status: 'locked', endedAt: null, durationMin: 180,
          kickoffAt: new Date(Date.now() - (promoted ? 121 : 119) * 60_000).toISOString(),
          viewer: { ...base.viewer, rsvp: 'in', hasCheckedIn: false, canEndMatch: true } };
        const { markup } = render(match);
        expect(markup).toContain('Full time');
        const output = process.env.FULL_TIME_VISUAL_DIR;
        if (output) {
          const { mkdirSync, writeFileSync } = await import('node:fs');
          const { StyleSheet } = await import('react-native');
          const { Colors } = await import('@/constants/theme');
          const sheet = (StyleSheet as unknown as { getSheet(): { textContent: string } }).getSheet();
          mkdirSync(output, { recursive: true });
          writeFileSync(`${output}/${mode}-${promoted ? 'after' : 'before'}.html`,
            `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${sheet.textContent}html,body{margin:0;height:100%;background:${Colors[mode].background};font-family:system-ui}#root{height:100%;display:flex;flex-direction:column}*{font-family:system-ui!important}</style></head><body><div id="root">${markup}</div></body></html>`);
        }
      }
    } finally { seams.visual = false; seams.mode = 'dark'; }
  });
  it.each([false, true])('orders ratings-first entry explicitly, leaving Recent and unmarked links lineup-first (wide=%s)', async wide => {
    seams.wide = wide; seams.viewerId = 'user-0';
    const match = await gameTeamFixture();
    match.awaySquad = null; match.opponentName = null;
    try {
      seams.from = 'ratings';
      const ratings = render(match);
      expect(ratings.markup.indexOf('day-ranking')).toBeLessThan(ratings.markup.indexOf('team-of-the-game'));
      expect(ratings.markup.indexOf('team-of-the-game')).toBeLessThan(ratings.markup.indexOf('lineup-pitch-proof'));
      expect(seams.buttons.findIndex(button => button.label === 'See who rated you')).toBeLessThan(seams.buttons.findIndex(button => button.label === 'Show all 14'));
      for (const from of [undefined, 'recent', 'unknown']) {
        seams.from = from;
        const ordinary = render(match).markup;
        expect(ordinary.indexOf('lineup-pitch-proof')).toBeLessThan(ordinary.indexOf('day-ranking'));
        expect(ordinary.indexOf('lineup-pitch-proof')).toBeLessThan(ordinary.indexOf('team-of-the-game'));
      }
    } finally { seams.from = undefined; seams.viewerId = null; seams.wide = false; }
  });
  it('offers Change location only to match controllers before full time', async () => {
    const source = await baseMatch();
    const open = { ...source, status: 'filling' as const, endedAt: null,
      kickoffAt: new Date(Date.now() + 60_000).toISOString(),
      viewer: { ...source.viewer, canManageMatch: true } };
    expect(render(open).button('Change location')).toBeDefined();
    expect(render({ ...open, viewer: { ...open.viewer, canManageMatch: false } }).button('Change location')).toBeUndefined();
    expect(render({ ...open, endedAt: new Date().toISOString() }).button('Change location')).toBeUndefined();
    expect(render({ ...open, status: 'cancelled' }).button('Change location')).toBeUndefined();
  });
  it.each([false, true])('places Team of the Game after ranking and lineup on the real screen (wide=%s)', async wide => {
    seams.wide = wide;
    const match = await gameTeamFixture();
    match.awaySquad = null;
    match.opponentName = null;
    const { markup } = render(match);
    expect(markup).toContain('team-of-the-game');
    expect(markup).toContain('day-ranking');
    expect(markup).toContain('lineup-pitch-proof');
    expect(markup.indexOf('day-ranking')).toBeLessThan(markup.indexOf('team-of-the-game'));
    expect(markup.indexOf('lineup-pitch-proof')).toBeLessThan(markup.indexOf('team-of-the-game'));
    for (const ratingsRevealedAt of [null, new Date(Date.now() + 60000).toISOString()])
      expect(render({ ...match, ratingsRevealedAt }).markup).not.toContain('team-of-the-game');
    seams.wide = false;
  });
  it.each([false, true])('offers call off to a non-host controller before kickoff and Full time after kickoff (wide=%s)', async wide => {
    seams.wide = wide;
    const base = await baseMatch();
    render({ ...base, status: 'filling', viewer: { ...base.viewer, isHost: false, canManageMatch: true, canCancelMatch: true, canEndMatch: false, canMarkNotPlayed: false } });
    expect(seams.buttons.some(button => button.label === 'Cancel this match')).toBe(true);
    render({ ...base, status: 'filling', viewer: { ...base.viewer, isHost: false, canManageMatch: true, canCancelMatch: false, canEndMatch: true, canMarkNotPlayed: true } });
    expect(seams.buttons.some(button => button.label === 'Cancel this match')).toBe(false);
    expect(seams.buttons.some(button => button.label === 'Full time')).toBe(true);
    expect(seams.buttons.some(button => button.label === 'This match didn’t happen')).toBe(true);
    render({ ...base, viewer: { ...base.viewer, isHost: true, canCancelMatch: false, canEndMatch: false, canMarkNotPlayed: false } });
    expect(seams.buttons.some(button => button.label === 'Cancel this match' || button.label === 'Full time')).toBe(false);
    seams.wide = false;
  });

  it.each([false, true])('opens account profiles using user ids and shows only revealed match scores (wide=%s)', async wide => {
    seams.wide = wide;
    const state = createReviewFixtureState(FIXTURE_ANCHOR);
    const completed = state.matches.find(match => match.status === 'completed' && !match.awaySquad)!;
    const match = await createMockApi(state).getMatch(completed.id);
    const scored = match.players.find(player => player.userId === state.currentUserId)!;
    const guest = { ...match.players[1]!, id: 'guest-row', userId: null, displayName: 'Accountless Guest' };
    const detail = { ...match, players: [...match.players, guest],
      recapRatings: [{ playerId: scored.id, dayRating: 82 }] };
    const view = render(detail);
    expect(view.markup).toContain(`Open ${scored.displayName}&#x27;s profile, rated 82`);
    const row = seams.recap.find(row => (row.row as { player: { id: string } }).player.id === scored.id)!;
    (row.onOpenProfile as () => void)();
    expect(seams.push).toHaveBeenCalledWith(`/player/${scored.userId}`);
    expect(row.dayRating).toBe(82);
    expect(seams.recap.filter(row => row.dayRating !== undefined)).toHaveLength(1);
    expect(seams.recap.find(row => (row.row as { player: { id: string } }).player.id === guest.id)?.onOpenProfile).toBeUndefined();
    render({ ...detail, ratingsRevealedAt: null });
    expect(seams.recap.every(row => row.dayRating === undefined)).toBe(true);
    render({ ...detail, recapRatings: undefined });
    expect(seams.recap.every(row => row.dayRating === undefined)).toBe(true);
    seams.wide = false;
  });

  it('names the actual ending actor and offers only an unexpired server-authorized undo', async () => {
    const base = await baseMatch();
    const until = new Date(Date.now() + 60_000).toISOString();
    const ended = { ...base, status: 'completed' as const, endedAt: new Date(Date.now() - 60_000).toISOString(),
      endedBy: { userId: base.hostId, displayName: 'Ada', automatic: false }, fullTimeUndoUntil: until,
      viewer: { ...base.viewer, canUndoFullTime: true } };
    const view = render(ended);
    expect(view.markup).toContain('Ended by Ada at');
    expect(view.button('Undo Full time')).toBeDefined();
    expect(render({ ...ended, viewer: { ...ended.viewer, canUndoFullTime: false } }).button('Undo Full time')).toBeUndefined();
    expect(render({ ...ended, fullTimeUndoUntil: new Date(Date.now() - 1).toISOString() }).button('Undo Full time')).toBeUndefined();
  });

  it('offers not-played and undo only from server capabilities and explains missing attendance without a result poster', async () => {
    const base = await baseMatch();
    const completed = { ...base, status: 'completed' as const, attendanceUnrecorded: true,
      viewer: { ...base.viewer, canMarkNotPlayed: true, canUndoNotPlayed: false } };
    const missing = render(completed);
    expect(missing.markup).toContain('No attendance recorded');
    expect(missing.button('This match didn’t happen')).toBeDefined();
    expect(missing.button('Undo not played')).toBeUndefined();
    const marked = render({ ...completed, status: 'cancelled', notPlayedAt: FIXTURE_ANCHOR.toISOString(),
      viewer: { ...completed.viewer, canMarkNotPlayed: false, canUndoNotPlayed: true } });
    expect(marked.button('Undo not played')).toBeDefined();
    expect(marked.button('This match didn’t happen')).toBeUndefined();
    expect(marked.markup).toContain('Attendance and results do not count.');
    const member = render({ ...completed, viewer: { ...completed.viewer, canMarkNotPlayed: false } });
    expect(member.button('This match didn’t happen')).toBeUndefined();
  });
  it('does not label a finished match lineup provisional when lockedAt is absent', async () => {
    const base = await baseMatch();
    for (const status of ['completed', 'settled'] as const) {
      const finished = { ...base, status, lockedAt: null } as MatchDetail;
      expect(render(finished).markup).not.toContain('Provisional');
    }
  });

  it('gives the home chair the first report, then collapses a saved correction behind Edit result', async () => {
    const base = await baseMatch();
    const unreported = { ...report('unreported', 0), outcome: null, homeScore: null, awayScore: null,
      reportedAt: null, challengeClosesAt: null };
    const first = render(withResult(base, unreported, { canReportResult: true }));
    (first.button('Report result')?.onPress as () => void)();
    // Owner, 2026-09-15: reporting starts from the scoreboard; outcome-only is the secondary path.
    expect(seams.report).toHaveBeenCalledWith({ kind: 'score', expectedRevision: 0, homeScore: 0, awayScore: 0 });
    expect(first.markup).toContain('Only know who won?');
    expect(first.button('Dispute this result')).toBeUndefined();

    const corrected = render(withResult(base, report('pending', 4), { canCorrectResult: true }));
    expect(corrected.markup).toContain('Pending');
    expect(corrected.markup).not.toContain('Saved · pending');
    expect(corrected.markup).toContain(`${base.squad.name} 2-1 ${base.awaySquad?.name}`);
    expect(corrected.markup).toContain('Edit result');
    expect(corrected.button('Save corrected result')).toBeUndefined();
    expect(corrected.markup).not.toContain('score 2');
    expect(corrected.button('Dispute this result')).toBeUndefined();

    const liveDispute = render(withResult(base, { ...report('disputed', 5), disputeWindowOpen: true },
      { canCorrectResult: true }));
    expect(liveDispute.markup).toContain(`${base.awaySquad?.name} disputed this result`);
    expect(liveDispute.markup).toContain('will not count unless they withdraw by');
    expect(liveDispute.button('Withdraw result dispute')).toBeUndefined();
    const closedDispute = render(withResult(base, { ...report('disputed', 5), disputeWindowOpen: false }, {}));
    expect(closedDispute.markup).toContain('does not count in either record');

    const closedUnreported = render(withResult(base, {
      ...report('closed_unreported', 0), outcome: null, homeScore: null, awayScore: null,
      reportedAt: null, challengeClosesAt: null,
    }, {}));
    expect(closedUnreported.markup).toContain('No result was reported before the deadline');
    expect(closedUnreported.markup).not.toContain('Saved ·');
  });

  it('gives the away chair dispute then withdrawal, and states pending/disputed/final outcomes', async () => {
    const base = await baseMatch();
    const pending = render(withResult(base, report('pending', 2), { canDisputeResult: true }));
    expect(pending.markup).toContain('Pending');
    expect(pending.markup).not.toMatch(/12:00:00/);
    (pending.button('Dispute this result')?.onPress as () => void)();
    expect(seams.dispute).toHaveBeenCalledWith({ expectedRevision: 2,
      actingSquadId: base.viewer.viewerSquadId });
    expect(pending.button('Save corrected result')).toBeUndefined();

    const disputed = render(withResult(base, { ...report('disputed', 3), disputeWindowOpen: true },
      { canWithdrawResultDispute: true }));
    expect(disputed.markup).toContain(`${base.awaySquad?.name} disputed this result`);
    expect(disputed.markup).toContain('will not count unless they withdraw by');
    (disputed.button('Withdraw result dispute')?.onPress as () => void)();
    expect(seams.withdraw).toHaveBeenCalledWith({ expectedRevision: 3,
      actingSquadId: base.viewer.viewerSquadId });

    const homeDispute = render(withResult(base, {
      ...report('disputed', 4), disputeWindowOpen: true, disputedBySide: 'home',
    }, {}));
    expect(homeDispute.markup).toContain(`${base.squad.name} disputed this result`);

    const final = render(withResult(base, report('final', 5), {}));
    expect(final.markup).toContain('Final');
    expect(final.markup).not.toContain('This result is final');
    expect(final.markup).not.toContain('Edit result');
    expect(final.button('Dispute this result')).toBeUndefined();
    expect(final.button('Withdraw result dispute')).toBeUndefined();

    const headToHead = render({ ...base, headToHead: {
      opponent: base.squad, wins: 2, draws: 1, losses: 3,
      disputesRaisedBySubject: 0, disputesRaisedByOpponent: 1,
      unreportedBySubject: 0, unreportedByOpponent: 0,
    } });
    // Owner walk-through, 2026-09-18: keep the record compact inside the matchup card.
    expect(headToHead.markup).toContain('HEAD TO HEAD');
    expect(headToHead.markup).toContain('2 W  ·  1 D  ·  3 L');
    expect(headToHead.markup).not.toContain('Your record against');
  });

  it.each(['home', 'away'] as const)('lets a dual controller dispute and withdraw for the %s squad', async side => {
    const base = await baseMatch();
    const squad = side === 'home' ? base.squad : base.awaySquad!;
    const pending = render(withResult(base, report('pending', 6), {
      canDisputeResult: true, viewerSquadId: null, sideSelectionNeeded: true,
    }));

    expect(pending.button('Dispute this result')).toBeUndefined();
    (pending.button(`Dispute for ${squad.name}`)?.onPress as () => void)();
    expect(seams.dispute).toHaveBeenCalledWith({ expectedRevision: 6, actingSquadId: squad.id });

    const disputed = render(withResult(base, {
      ...report('disputed', 7), disputeWindowOpen: true, disputedBySide: side,
    }, { canWithdrawResultDispute: true, viewerSquadId: squad.id, sideSelectionNeeded: false }));
    (disputed.button('Withdraw result dispute')?.onPress as () => void)();
    expect(seams.withdraw).toHaveBeenCalledWith({ expectedRevision: 7, actingSquadId: squad.id });
  });

  it.each(['home', 'away'] as const)('keeps a side-less %s dispute withdrawal reachable from stored ownership', async side => {
    const base = await baseMatch();
    const squad = side === 'home' ? base.squad : base.awaySquad!;
    const disputed = render(withResult(base, {
      ...report('disputed', 8), disputeWindowOpen: true, disputedBySide: side,
    }, { canWithdrawResultDispute: true, viewerSquadId: null, sideSelectionNeeded: true }));

    (disputed.button('Withdraw result dispute')?.onPress as () => void)();
    expect(seams.withdraw).toHaveBeenCalledWith({ expectedRevision: 8, actingSquadId: squad.id });
  });
});
