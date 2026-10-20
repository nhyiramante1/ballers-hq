import { matchSummarySchema, type MatchDetail, type MatchSummary, type SquadMember } from '@campus-ball/shared/contract';
import { createMockApi, type MatchApi } from '@campus-ball/shared/mock';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const runtime = vi.hoisted(() => ({
  api: null as MatchApi | null,
  values: [] as unknown[],
  writes: [] as Array<{ slot: number; value: unknown }>,
  load: null as (() => Promise<void>) | null,
  focus: null as (() => () => void) | null,
  stored: null as string | null,
}));
vi.mock('react', async importOriginal => ({
  ...await importOriginal<typeof import('react')>(),
  useCallback: (callback: unknown) => callback,
  useRef: (current: unknown) => ({ current }),
  useState: (initial: unknown) => {
    const slot = runtime.values.length;
    runtime.values.push(typeof initial === 'function' ? initial() : initial);
    return [runtime.values[slot], (update: unknown) => {
      const value = typeof update === 'function' ? update(runtime.values[slot]) : update;
      runtime.values[slot] = value; runtime.writes.push({ slot, value });
    }];
  },
}));
vi.mock('expo-image', () => ({ Image: () => null }));
vi.mock('expo-symbols', () => ({ SymbolView: () => null }));
vi.mock('expo-blur', () => ({ BlurView: () => null }));
vi.mock('@/components/ui/loading-ball', () => ({ CenteredLoadingScreen: () => null, LoadingBall: () => null }));
vi.mock('@/components/squad/squad-next-match', () => ({ SquadNextMatch: () => null }));
vi.mock('@/components/player/player-badge', () => ({ PlayerBadge: () => null }));
vi.mock('@/providers/experience-mode-provider', () => ({ useExperienceMode: () => ({ mode: 'guest' }) }));
vi.mock('expo-router', () => ({
  router: { push: vi.fn(), setParams: vi.fn() }, useLocalSearchParams: () => ({}),
  useFocusEffect: (callback: () => () => void) => { runtime.focus = callback; },
}));
vi.mock('@/hooks/use-match-api', () => ({ useMatchApi: () => runtime.api }));
vi.mock('@/hooks/use-theme', async () => {
  const { Colors } = await import('@/constants/theme');
  return { useTheme: () => Colors.dark };
});
vi.mock('@/hooks/use-blocked-ids', () => ({ useBlockedIds: () => ({ state: 'ready', ids: new Set() }) }));
vi.mock('@/hooks/use-wide-web-layout', () => ({ useWideWebLayout: () => false }));
vi.mock('@/hooks/use-pull-to-refresh', () => ({ usePullToRefresh: (load: () => Promise<void>) => {
  runtime.load = load; return { stage: 'idle', scrollProps: {}, scrollRef: null };
} }));
vi.mock('@/lib/selected-squad-store', () => ({
  readSelectedSquad: async () => runtime.stored, writeSelectedSquad: vi.fn(),
}));

import SquadScreen from '@/app/(tabs)/squad';

const MEMBERS = 0; const MATCHES = 1; const LOADING = 8; const DETAILS = 17;
function deferred<Value>() {
  let resolve!: (value: Value) => void;
  const promise = new Promise<Value>(done => { resolve = done; });
  return { promise, resolve };
}

async function setup(historyLength: number, upcoming = true) {
  const api = createMockApi();
  const [squad] = await api.listMySquads();
  if (!squad) throw new Error('The fixture needs a squad');
  const listed = (await api.listMatches()).find(match => match.squad.id === squad.id);
  if (!listed) throw new Error('The fixture needs a match');
  const source = await api.getMatch(listed.id);
  const detail: MatchDetail = { ...source, status: 'filling' };
  const summary = matchSummarySchema.parse(detail);
  const history: MatchSummary[] = Array.from({ length: historyLength }, (_, index) => ({
    ...summary, id: `history-${index}`, status: 'completed',
  }));
  const summaries = [...history, ...(upcoming ? [summary] : [])];
  const calls = {
    squads: vi.spyOn(api, 'listMySquads'),
    list: vi.spyOn(api, 'listMatches').mockResolvedValue(summaries),
    me: vi.spyOn(api, 'me'),
    members: vi.spyOn(api, 'listSquadMembers'),
    detail: vi.spyOn(api, 'getMatch').mockResolvedValue(detail),
  };
  runtime.api = api; runtime.stored = squad.id;
  SquadScreen();
  if (!runtime.load) throw new Error('The screen did not register refresh');
  return { calls, detail, summaries, squad, load: runtime.load };
}

beforeEach(() => {
  runtime.values = []; runtime.writes = []; runtime.load = null; runtime.focus = null; runtime.stored = null;
});

describe('Squad screen request budget and load lifecycle', () => {
  it.each([0, 40, 500])('loads at most one detail with %s historical matches on focus and refresh', async history => {
    const { calls, detail, summaries, load } = await setup(history);
    runtime.focus!();
    await vi.waitFor(() => expect(runtime.values[DETAILS]).toBeInstanceOf(Map));
    await vi.waitFor(() => expect(calls.detail).toHaveBeenCalledOnce());
    await vi.waitFor(() => expect(runtime.values[MATCHES]).toBe(summaries));
    expect(runtime.values[DETAILS]).toEqual(new Map([[detail.id, detail]]));
    for (const call of Object.values(calls)) expect(call).toHaveBeenCalledOnce();
    expect(calls.detail).toHaveBeenCalledWith(detail.id);
    await load();
    for (const call of Object.values(calls)) expect(call).toHaveBeenCalledTimes(2);
    expect(runtime.writes.filter(write => write.slot === LOADING).map(write => write.value))
      .toEqual([true, false, false, false]);
  });

  it('fetches no details when there is only history, or no selected squad', async () => {
    const { calls, load } = await setup(100, false);
    await load(); expect(calls.detail).not.toHaveBeenCalled();
    expect(runtime.values[DETAILS]).toEqual(new Map());
    calls.squads.mockResolvedValue([]);
    await load(); expect(calls.detail).not.toHaveBeenCalled();
    expect(calls.members).toHaveBeenCalledOnce();
  });

  it('publishes members before waiting for the next detail', async () => {
    const { calls, detail, load } = await setup(100);
    const roster = deferred<SquadMember[]>(); const next = deferred<MatchDetail>();
    calls.members.mockReturnValue(roster.promise); calls.detail.mockReturnValue(next.promise);
    const pending = load();
    await vi.waitFor(() => expect(calls.members).toHaveBeenCalledOnce());
    expect(calls.detail).not.toHaveBeenCalled();
    roster.resolve([]);
    await vi.waitFor(() => expect(calls.detail).toHaveBeenCalledOnce());
    expect(runtime.writes.some(write => write.slot === MEMBERS)).toBe(true);
    expect(runtime.writes.some(write => write.slot === MATCHES || write.slot === DETAILS)).toBe(false);
    next.resolve(detail); await pending;
    expect(runtime.values[DETAILS]).toEqual(new Map([[detail.id, detail]]));
  });

  it('does not let an older refresh overwrite newer summaries or the held detail', async () => {
    const { calls, detail, load } = await setup(10);
    const old = deferred<MatchDetail>();
    calls.detail.mockReturnValueOnce(old.promise);
    const first = load();
    await vi.waitFor(() => expect(calls.detail).toHaveBeenCalledOnce());
    const fresh = { ...detail, title: 'Fresh detail' };
    const summaries = [matchSummarySchema.parse(fresh)];
    calls.list.mockResolvedValueOnce(summaries); calls.detail.mockResolvedValueOnce(fresh);
    await load(); old.resolve(detail); await first;
    expect(runtime.values[MATCHES]).toBe(summaries);
    expect(runtime.values[DETAILS]).toEqual(new Map([[fresh.id, fresh]]));
  });

  it('does not commit details after focus cleanup invalidates an in-flight request', async () => {
    const { calls, detail } = await setup(10);
    const pending = deferred<MatchDetail>(); calls.detail.mockReturnValue(pending.promise);
    const cleanup = runtime.focus!();
    await vi.waitFor(() => expect(calls.detail).toHaveBeenCalledOnce());
    cleanup(); pending.resolve(detail);
    await new Promise(done => setTimeout(done, 0));
    expect(runtime.writes.some(write => write.slot === MATCHES || write.slot === DETAILS)).toBe(false);
  });
});
