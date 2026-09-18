import { describe, expect, it } from 'vitest';
import { createMockApi, createReviewFixtureState } from './index';

describe('mock squad result projections', () => {
  it.each(['home', 'away'] as const)('projects inverse record and head-to-head for the %s chair', async chair => {
    const now = new Date('2026-09-15T00:00:00Z');
    const state = createReviewFixtureState(now);
    const match = state.matches.find(row => row.awaySquad != null);
    const home = state.squads.find(row => row.id === match?.squad.id);
    const away = state.squads.find(row => row.id === match?.awaySquad?.id);
    if (!home || !away || !match) throw new Error('Missing result fixtures');
    match.kickoffAt = '2026-09-10T00:00:00Z';
    match.status = 'completed';
    match.opponentResponse = { status: 'accepted', respondedAt: '2026-09-01T00:00:00Z' };
    match.result = {
      status: 'final', reportClosesAt: '2026-09-13T01:00:00Z', revision: 1,
      outcome: 'home_win', homeScore: 2, awayScore: 1,
      reportedAt: '2026-09-10T02:00:00Z', challengeClosesAt: '2026-09-13T02:00:00Z',
    };
    if (chair === 'away') {
      const awayMember = state.players.find(player => away.memberIds.includes(player.id));
      if (!awayMember) throw new Error('Missing away member');
      state.currentUserId = awayMember.id;
    }
    const api = createMockApi(state);
    const subject = chair === 'home' ? home : away;
    expect((await api.listMySquads()).find(row => row.id === subject.id)?.resultRecord)
      .toMatchObject(chair === 'home' ? { wins: 1, losses: 0 } : { wins: 0, losses: 1 });
    expect((await api.getMatch(match.id)).headToHead)
      .toMatchObject(chair === 'home' ? { wins: 1, losses: 0 } : { wins: 0, losses: 1 });
  });
});
