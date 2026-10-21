/**
 * **Does the screen still ask? — Codex Third and Codex New, one level apart.**
 *
 * The editor's rules were extracted into `lineupEditorState` so they could be tested. They were,
 * and the tests killed mutations *inside that function* — while two probes at the real caller
 * lines stayed green: sending `preview` to the pitch instead of `shownPlayers`, and restoring
 * `saveReady = complete && balanced`. **Testing a rule cannot detect the screen abandoning it.**
 *
 * So this exercises the screen's own props: what `FormationPitch` is handed, what the Save control
 * is given, and what reaches `saveLineup`.
 *
 * Lives outside `src/app/` because Expo Router bundles every file under it — see
 * `squad-manage.test.tsx` for the incident that established that.
 */
import type { LineupAssignment, MatchDetail, TeamColours } from '@campus-ball/shared/contract';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-09-20T10:00:00Z')); });
afterEach(() => vi.useRealTimers());

/**
 * The harness supplies the seam; each suite installs it. A static render runs no effects, so the
 * screen's state has to be seeded in declaration order — assignments first, team colours last.
 */
vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  const { takeStaticScreenState } = await import('@/test-support/static-screen-state');
  const useState = ((initial: unknown) => {
    const next = takeStaticScreenState();
    return next.overridden ? [next.value, () => {}] : actual.useState(initial);
  }) as typeof actual.useState;
  return { ...actual, useState };
});

vi.mock('expo-image', () => ({ Image: 'Image' }));
vi.mock('expo-symbols', () => ({ SymbolView: 'symbol-view' }));
vi.mock('expo-router', () => ({
  router: { push: vi.fn(), back: vi.fn() },
  useLocalSearchParams: () => ({ id: 'match-1' }),
  useFocusEffect: vi.fn(),
}));
vi.mock('react-native-gesture-handler', () => ({
  GestureDetector: 'gesture-detector',
  GestureHandlerRootView: 'gesture-root',
  Gesture: { Pan: () => ({
    enabled: () => ({ minDistance: () => ({ maxPointers: () => ({ shouldCancelWhenOutside: () => ({ onBegin: () => ({ onStart: () => ({ onUpdate: () => ({ onEnd: () => ({ onFinalize: () => ({ runOnJS: () => ({}) }) }) }) }) }) }) }) }) }),
  }) },
}));
/**
 * **Recorded, not walked.** The harness renders to a markup *string*, so the only way to see what
 * the screen handed a child is to be that child.
 */
const seams = vi.hoisted(() => ({
  pitch: [] as Record<string, unknown>[],
  buttons: [] as Record<string, unknown>[],
}));
vi.mock('@/components/lineup/formation-pitch', () => ({
  FormationPitch: (props: Record<string, unknown>) => { seams.pitch.push(props); return null; },
  GhostJersey: () => null,
  compactLineupName: (name: string) => name,
}));
vi.mock('@/components/ui/action-button', () => ({
  ActionButton: (props: Record<string, unknown>) => { seams.buttons.push(props); return null; },
}));
vi.mock('@/components/ui/back-button', () => ({ BackButton: 'back-button' }));
vi.mock('@/components/ui/screen', () => ({ Screen: 'screen' }));
vi.mock('@/components/themed-text', () => ({ ThemedText: 'themed-text' }));
vi.mock('@/hooks/use-theme', async () => {
  const { Colors } = await import('@/constants/theme');
  return { useTheme: () => Colors.dark };
});

const saveLineup = vi.fn();
const saveSideLineup = vi.fn();
const matchState: { detail: MatchDetail | null; viewerId: string | null } = {
  detail: null,
  viewerId: null,
};
vi.mock('@/hooks/use-match', () => ({
  useMatch: () => ({
    match: matchState.detail,
    viewerId: matchState.viewerId,
    loading: false,
    pending: false,
    error: null,
    saveLineup,
    saveSideLineup,
  }),
}));

import { USE_INITIAL_SCREEN_STATE } from '@/test-support/static-screen-state';
import { renderStaticScreen } from '@/test-support/screen-render';
import { createMockApi } from '@campus-ball/shared/mock';
import LineupScreen from '@/app/lineup/[id]';
import { setPitchStyle } from '@/lib/pitch-style';

afterEach(() => setPitchStyle('angled'));

type TestElement = ReactElement<Record<string, unknown> & { children?: unknown }>;

function walk(node: unknown): TestElement[] {
  if (node === null || node === undefined || typeof node === 'boolean') return [];
  if (Array.isArray(node)) return node.flatMap(walk);
  if (typeof node !== 'object') return [];
  const element = node as TestElement;
  return [element, ...walk(element.props?.children)];
}

const COLOURS: TeamColours = { a: 'green', b: 'white' };

function player(id: string, squadId: string | null, userId = id) {
  return {
    id, squadId, userId, displayName: id, avatarUrl: null,
    rsvp: 'in' as const, rsvpAt: '2026-09-13T10:00:00.000Z', source: 'app' as const,
    isVerified: true, checkedInAt: null, attendance: 'unknown' as const,
    team: null, lineupSlot: null, badge: 'new' as const, preferredPositions: [],
  };
}

/** Five home and three away, all confirmed: a complete, deliberately uneven fixed-side lineup. */
const HOME_IDS = ['h1', 'h2', 'h3', 'h4', 'h5'];
const AWAY_IDS = ['a1', 'a2', 'a3'];

const assignments: LineupAssignment[] = [
  { playerId: 'h1', team: 'a', slot: { position: 'gk', ordinal: 1 } },
  { playerId: 'h2', team: 'a', slot: { position: 'def', ordinal: 1 } },
  { playerId: 'h3', team: 'a', slot: { position: 'mid', ordinal: 1 } },
  { playerId: 'h4', team: 'a', slot: { position: 'mid', ordinal: 2 } },
  { playerId: 'h5', team: 'a', slot: { position: 'fwd', ordinal: 1 } },
  { playerId: 'a1', team: 'b', slot: { position: 'gk', ordinal: 1 } },
  { playerId: 'a2', team: 'b', slot: { position: 'def', ordinal: 1 } },
  { playerId: 'a3', team: 'b', slot: { position: 'mid', ordinal: 1 } },
];

function squadMatch(): MatchDetail {
  return {
    id: 'match-1', slug: 'm1', status: 'filling',
    kickoffAt: '2026-09-20T10:00:00.000Z',
    durationMin: 90,
    venue: { name: 'Phi Chi Field' },
    squad: { id: 'home', name: 'Riverside FC', crest: null, timezone: 'UTC' },
    awaySquad: { id: 'away', name: 'Knollcrest United', crest: null, timezone: 'UTC' },
    players: [
      ...HOME_IDS.map((id) => player(id, 'home')),
      ...AWAY_IDS.map((id) => player(id, 'away')),
    ],
    roles: [], counts: { confirmed: 8 }, lockedAt: null,
    ratingReceived: null,
    lineup: { revision: 1, generatedAt: null, updatedAt: null, isStale: false, teamColours: COLOURS },
    viewer: { rsvp: 'in', canEditLineup: true },
  } as unknown as MatchDetail;
}

function renderEditorWith(detail: MatchDetail, viewerId: string, seeded: LineupAssignment[]) {
  matchState.detail = detail;
  matchState.viewerId = viewerId;
  saveLineup.mockReset();
  saveSideLineup.mockReset();
  seams.pitch.length = 0;
  seams.buttons.length = 0;
  return renderStaticScreen(LineupScreen, {
    api: createMockApi(),
    params: { id: 'match-1' },
    state: [
      seeded,
      USE_INITIAL_SCREEN_STATE, USE_INITIAL_SCREEN_STATE, USE_INITIAL_SCREEN_STATE,
      USE_INITIAL_SCREEN_STATE, USE_INITIAL_SCREEN_STATE,
      COLOURS,
    ],
  });
}

function renderEditor(viewerId: string, detail: MatchDetail = squadMatch()) {
  matchState.detail = detail;
  matchState.viewerId = viewerId;
  saveLineup.mockReset();
  saveSideLineup.mockReset();
  seams.pitch.length = 0;
  seams.buttons.length = 0;
  return renderStaticScreen(LineupScreen, {
    api: createMockApi(),
    params: { id: 'match-1' },
    state: [
      assignments,
      USE_INITIAL_SCREEN_STATE, USE_INITIAL_SCREEN_STATE, USE_INITIAL_SCREEN_STATE,
      USE_INITIAL_SCREEN_STATE, USE_INITIAL_SCREEN_STATE,
      COLOURS,
    ],
  });
}

/** The props the screen actually hands its pitch, not the ones a helper computed. */
function pitchProps() {
  const pitch = seams.pitch.at(-1);
  if (!pitch) throw new Error('The editor did not render a pitch');
  return pitch as unknown as { players: { id: string }[]; angled?: boolean };
}

function saveControl() {
  const save = seams.buttons.find((props) => /Save lineup|Saving/.test(String(props.label ?? '')));
  if (!save) throw new Error('The editor did not render a Save control');
  return save as unknown as { disabled?: boolean; onPress?: () => void };
}

describe('what the lineup editor hands its own controls', () => {
  it('does not describe a completed or settled lineup as provisional', () => {
    expect(renderEditor('h1')).toContain('Provisional lineup');
    for (const status of ['completed', 'settled'] as const) {
      expect(renderEditor('h1', { ...squadMatch(), status })).not.toContain('Provisional lineup');
    }
  });

  /**
   * Codex New's probe 1: changing `players={shownPlayers}` to `players={preview}` at the caller
   * left every helper test green while fully placed opponents became interactive again on a pitch
   * claiming one side.
   */
  it('hands the pitch only the viewer own side, for a home viewer', () => {
    const props = (renderEditor('h1'), pitchProps());
    expect(props.players.map((row) => row.id).sort()).toEqual(HOME_IDS);
    expect(props.angled).toBe(true);
  });

  /** The same question from the other chair, which is where this stack has hidden bugs before. */
  it('hands the pitch only the viewer own side, for an away viewer', () => {
    const props = (renderEditor('a1'), pitchProps());
    expect(props.players.map((row) => row.id).sort()).toEqual(AWAY_IDS);
    expect(props.angled).toBe(true);
  });

  /**
   * Codex New's probe 2: restoring `saveReady = complete && balanced` at the caller left the helper
   * test green while the real Save control stayed disabled on a valid 5-v-3 fixed side.
   */
  it('enables Save on a complete uneven fixed side', () => {
    expect((renderEditor('h1'), saveControl().disabled)).toBe(false);
  });

  /** The ordinary-match control: both sides owned, so balance is a rule again. */
  it('keeps Save disabled on an unbalanced ordinary match before kickoff, and enables it when balanced', () => {
    const ordinary = { ...squadMatch(), awaySquad: null, kickoffAt: new Date(Date.now() + 86_400_000).toISOString() };
    ordinary.players = ordinary.players.map((row) => ({ ...row, squadId: null }));
    expect((renderEditor('h1', ordinary), saveControl().disabled)).toBe(true);

    const evenSix = ['h1', 'h2', 'h3', 'a1', 'a2', 'a3'];
    const balancedMatch = {
      ...ordinary,
      players: ordinary.players.filter((row) => evenSix.includes(row.id)),
    };
    renderEditorWith(balancedMatch, 'h1', assignments.filter(
      (entry) => ['h1', 'h2', 'h3', 'a1', 'a2', 'a3'].includes(entry.playerId),
    ));
    expect(saveControl().disabled).toBe(false);
  });

  it('saves uneven sides after kickoff, when the lineup records who actually played (owner, 2026-10-19)', () => {
    const played = { ...squadMatch(), awaySquad: null, kickoffAt: new Date(Date.now() - 3_600_000).toISOString() };
    played.players = played.players.map((row) => ({ ...row, squadId: null }));
    expect((renderEditor('h1', played), saveControl().disabled)).toBe(false);
  });

  it('offers only the home pitch and allows a complete 5-v-0 off-app lineup', () => {
    const offApp = {
      ...squadMatch(), awaySquad: null, opponentName: 'Eastside Rovers',
      players: HOME_IDS.map((id) => player(id, null)),
    };
    const markup = renderEditorWith(offApp, 'h1', assignments.filter((row) => row.team === 'a'));
    expect(pitchProps().angled).toBe(true);
    expect(pitchProps().players.map((row) => row.id).sort()).toEqual(HOME_IDS);
    expect(saveControl().disabled).toBe(false);
    expect(markup).toContain('Build our lineup');
    expect(markup).toContain('Riverside FC');
    expect(markup).not.toContain('Team 2');
    saveControl().onPress?.();
    expect(saveLineup.mock.calls[0]?.[0]).toMatchObject({
      assignments: assignments.filter((row) => row.team === 'a'),
    });
  });

  /**
   * The opponent is hidden from the pitch, **not dropped from the lineup**. Their placements must
   * still reach the server or saving would silently wipe the other squad.
   */
  /**
   * **The bench — owner, 2026-09-22.** Nine confirmed players in a seven-a-side. The editor used to
   * hide the team sheets until every one of them held a slot and disabled Save until then, so the
   * arrangement the manager actually wanted could not be filed.
   */
  it('keeps Save available with players left on the bench, and names the bench', () => {
    const markup = renderEditorWith(squadMatch(), 'h1', assignments.filter((row) => row.playerId !== 'h5'));

    expect(saveControl().disabled).toBe(false);
    expect(markup).toContain('Bench');
    // The bench is named even when nobody is on it, so a manager can find it mid-match.
    expect(renderEditorWith(squadMatch(), 'h1', assignments)).toContain('Everyone confirmed is on the pitch');
  });

  it('does not repeat on-pitch players as cards below the bench', () => {
    const markup = renderEditorWith(squadMatch(), 'h1', assignments.filter((row) => row.playerId !== 'h5'));
    expect(markup).toContain('h5');
    expect(markup).not.toContain('h2');
    expect(markup).toContain('lineup-bench');
  });

  it('keeps the same side and bench in flat editing mode without requiring balanced squads', () => {
    setPitchStyle('flat');
    const markup = renderEditor('h1');
    expect(pitchProps().angled).toBe(false);
    expect((seams.pitch.at(-1) as { oneSide: boolean }).oneSide).toBe(true);
    expect(pitchProps().players.map(row => row.id).sort()).toEqual(HOME_IDS);
    expect(saveControl().disabled).toBe(false);
    expect(markup).toContain('Bench');
  });

  it('does not expose editing to a viewer without lineup permission', () => {
    renderEditor('h1', { ...squadMatch(), viewer: { ...squadMatch().viewer, canEditLineup: false, isHost: false } });
    expect(seams.pitch).toHaveLength(0);
    expect(seams.buttons.some(p => p.label === 'Save lineup')).toBe(false);
  });

  /**
   * Owner, 2026-09-21: moves in the demo's Riverside v Knollcrest editor "don't seem to save". A
   * squad match with per-side settings saves the viewer's side through the side endpoint; the
   * whole-match save demands the other squad's players, which a private opponent never sends.
   */
  it('saves only the viewer side through the side endpoint in a squad match with settings', () => {
    renderEditor('h1', {
      ...squadMatch(),
      squadMatchSettings: {
        homeMinPlayers: 5, awayMinPlayers: 3, homeConfirmed: 5, awayConfirmed: 3,
        homeSharesLineup: true, awaySharesLineup: false, revision: 4,
      },
    } as MatchDetail);
    saveControl().onPress?.();
    expect(saveLineup).not.toHaveBeenCalled();
    expect(saveSideLineup).toHaveBeenCalledTimes(1);
    const payload = saveSideLineup.mock.calls[0]?.[0] as {
      sideSquadId: string; expectedSettingsRevision: number; assignments: LineupAssignment[];
    };
    expect(payload).toMatchObject({ sideSquadId: 'home', expectedRevision: 1, expectedSettingsRevision: 4 });
    expect(payload.assignments.map((entry) => entry.playerId).sort()).toEqual([...HOME_IDS].sort());
  });

  it('still submits the opponent assignments it does not draw', () => {
    renderEditor('h1');
    saveControl().onPress?.();
    expect(saveLineup).toHaveBeenCalledTimes(1);
    const payload = saveLineup.mock.calls[0]?.[0] as { assignments: LineupAssignment[] };
    expect(payload.assignments.map((entry) => entry.playerId).sort())
      .toEqual([...AWAY_IDS, ...HOME_IDS].sort());
  });

  it('keeps the completed editor usable during grace and closes an already loaded editor at the deadline', () => {
    const detail = { ...squadMatch(), status: 'completed' as const };
    vi.setSystemTime(new Date('2026-09-20T11:49:00Z'));
    const markup = renderEditor('h1', detail);
    expect(seams.pitch).toHaveLength(1);
    expect(markup).toContain('Running over? Lineup stays open until 11:50 AM');
    const save = saveControl();
    save.onPress?.();
    expect(saveLineup).toHaveBeenCalledTimes(1);
    saveLineup.mockClear();
    vi.setSystemTime(new Date('2026-09-20T11:50:00Z'));
    save.onPress?.();
    expect(saveLineup).not.toHaveBeenCalled();
    expect(renderEditor('h1', detail)).toContain('The lineup is closed.');
    expect(seams.pitch).toHaveLength(0);
  });

  it('edits a finished lineup beyond grace and blocks a save at the reveal deadline', () => {
    const detail = { ...squadMatch(), status: 'completed' as const,
      lineup: { ...squadMatch().lineup, controllerEditingClosesAt: '2026-09-21T11:30:00Z',
        afterFullTimeEdit: { at: '2026-09-20T12:00:00Z', displayName: 'Mante' } } };
    vi.setSystemTime(new Date('2026-09-20T12:30:00Z'));
    const markup = renderEditor('h1', detail);
    expect(markup).toContain('Edited after full time by Mante');
    expect(markup).toContain('until ratings reveal');
    const save = saveControl();
    save.onPress?.();
    expect(saveLineup).toHaveBeenCalledTimes(1);
    saveLineup.mockClear();
    vi.setSystemTime(new Date('2026-09-21T11:30:00Z'));
    save.onPress?.();
    expect(saveLineup).not.toHaveBeenCalled();
    expect(renderEditor('h1', detail)).toContain('The lineup is closed.');
  });
});


it('offers a coming-later player on the editor bench with an arrival label and allows saves with them benched or placed', () => {
  const detail = squadMatch();
  detail.squad.timezone = 'America/New_York';
  detail.players.push({ ...player('later', 'home'), displayName: 'Later Player', jerseyNo: 27,
    arrangedArrivalAt: '2026-09-20T10:20:00Z' });
  const markup = renderEditor('h1', detail);
  expect(markup).toContain('Later Player');
  expect(markup).toContain('Coming later');
  expect(markup).toContain('6:20 AM');
  expect(markup).toContain('1 on the bench');
  expect(markup).not.toContain('Everyone confirmed is on the pitch');
  expect(saveControl().disabled).toBe(false);
  saveControl().onPress?.();
  expect(saveLineup.mock.calls[0]?.[0].assignments.some((row: LineupAssignment) => row.playerId === 'later')).toBe(false);
  const placed: LineupAssignment[] = [...assignments, { playerId: 'later', team: 'a', slot: { position: 'def', ordinal: 2 } }];
  const placedMarkup = renderEditorWith(detail, 'h1', placed);
  expect(pitchProps().players.map(row => row.id)).toContain('later');
  expect(placedMarkup).not.toContain('Later Player');
  expect(saveControl().disabled).toBe(false);
  saveControl().onPress?.();
  expect(saveLineup.mock.calls[0]?.[0].assignments).toEqual(placed);
});
