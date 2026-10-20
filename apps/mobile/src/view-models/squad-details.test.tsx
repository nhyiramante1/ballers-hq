import { matchSummarySchema, type MatchDetail } from '@campus-ball/shared/contract';
import { createFixtureState, createMockApi, createReviewFixtureState, type MockState } from '@campus-ball/shared/mock';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-image', () => ({ Image: () => null }));
vi.mock('expo-symbols', () => ({ SymbolView: () => null }));
vi.mock('expo-router', () => ({ router: { push: vi.fn() } }));
vi.mock('@/hooks/use-theme', async () => {
  const { Colors } = await import('@/constants/theme');
  return { useTheme: () => Colors.dark };
});

import { SquadWideContext } from '@/components/squad/squad-wide-context';
import { MatchRowCompact } from '@/components/ui/match-row-compact';
import { squadDetailIds, squadMatchSections } from './squad-details';

async function pairs(state: MockState) {
  const api = createMockApi(state);
  return Promise.all((await api.listMatches()).map(async listed => ({
    summary: matchSummarySchema.parse(listed), detail: await api.getMatch(listed.id),
  })));
}

const ids = (matches: readonly { id: string }[]) => matches.map(match => match.id);
const onPress = () => {};

async function expectAgreement(state: MockState) {
  const all = await pairs(state);
  const summaries = all.map(pair => pair.summary);
  const details = all.map(pair => pair.detail);
  const squadIds = [...new Set(details.flatMap(match => [match.squad.id, match.awaySquad?.id ?? null]))];
  for (const { summary, detail } of all) {
    expect(summary).not.toHaveProperty('players');
    expect(summary).not.toHaveProperty('lineup');
    expect(renderToStaticMarkup(createElement(MatchRowCompact, { match: summary, onPress })))
      .toBe(renderToStaticMarkup(createElement(MatchRowCompact, { match: detail, onPress })));
  }
  for (const squadId of [...squadIds, 'not-a-member']) {
    for (const now of [state.now, ...details.flatMap(match => [
      new Date(Date.parse(match.kickoffAt) - 1), new Date(Date.parse(match.kickoffAt) + 1),
      new Date(Date.parse(match.kickoffAt) + 7 * 86_400_000 + 1),
    ])]) {
      const summary = squadMatchSections(summaries, squadId, now);
      const detail = squadMatchSections(details, squadId, now);
      expect(summary.next?.id).toBe(detail.next?.id);
      expect(ids(summary.upcoming)).toEqual(ids(detail.upcoming));
      expect(ids(summary.recent)).toEqual(ids(detail.recent));
      expect(squadDetailIds(summaries, squadId)).toEqual(detail.next ? [detail.next.id] : []);
    }
  }
  const [squad] = await createMockApi(state).listMySquads();
  if (!squad) throw new Error('The fixture needs a squad');
  const next = squadMatchSections(summaries, squad.id).next;
  const detail = details.find(match => match.id === next?.id) ?? null;
  const props = { squad, memberCount: squad.memberCount, reliableCount: 2 };
  expect(renderToStaticMarkup(createElement(SquadWideContext, { ...props, next })))
    .toBe(renderToStaticMarkup(createElement(SquadWideContext, { ...props, next: detail })));
}

describe('Squad summary and detail agreement', () => {
  it('keeps all section picks, compact rows and wide context identical for default fixtures', async () => {
    await expectAgreement(createFixtureState());
  });

  it('keeps completed, revealed and squad-vs-squad review fixtures identical', async () => {
    await expectAgreement(createReviewFixtureState(new Date('2026-10-15T20:00:00Z')));
  });

  it('preserves actual kit names on a final in-squad score without carrying a lineup', async () => {
    const state = createReviewFixtureState(new Date('2026-10-15T20:00:00Z'));
    const match = state.matches.find(candidate => !candidate.awaySquad && candidate.status === 'completed');
    if (!match) throw new Error('The fixture needs a completed in-squad match');
    match.opponentName = null;
    match.lineup.teamColours = { a: 'black', b: 'white' };
    match.result = {
      status: 'final', outcome: 'home_win', homeScore: 3, awayScore: 1, forfeitedSide: null,
      revision: 1, reportClosesAt: '2026-10-18T20:00:00Z', reportedAt: '2026-10-15T19:00:00Z',
      challengeClosesAt: '2026-10-15T19:00:00Z',
    };
    const pair = (await pairs(state)).find(candidate => candidate.summary.id === match.id)!;
    expect(pair.summary.resultTeamColours).toEqual({ a: 'black', b: 'white' });
    expect(renderToStaticMarkup(createElement(MatchRowCompact, { match: pair.summary, onPress })))
      .toContain('Black 3-1 White');
    await expectAgreement(state);
  });

  it('uses home or away membership and the existing kickoff/status priority, never history or another squad', async () => {
    const [{ detail }] = await pairs(createFixtureState());
    const finished: MatchDetail = { ...detail, id: 'finished', status: 'completed' };
    const away: MatchDetail = { ...detail, id: 'away', status: 'locked', awaySquad: { ...detail.squad, id: 'selected' } };
    const sameTime: MatchDetail = { ...away, id: 'live', status: 'live' };
    const draft: MatchDetail = { ...away, id: 'draft', status: 'draft', kickoffAt: '2020-01-01T00:00:00Z' };
    const list = [finished, draft, away, sameTime];
    expect(squadDetailIds(list, 'selected')).toEqual(['live']);
    expect(squadMatchSections(list, 'selected').upcoming.map(match => match.id)).toEqual(['away', 'draft']);
    expect(squadDetailIds([finished], detail.squad.id)).toEqual([]);
    expect(squadDetailIds(list, 'unrelated')).toEqual([]);
    expect(squadDetailIds(list, null)).toEqual([]);
    expect(squadDetailIds([], detail.squad.id)).toEqual([]);
  });
});
