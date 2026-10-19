import { describe, expect, it } from 'vitest';
import { createFixtureState, createMockApi } from './index';

describe('open-ended mock parity', () => {
  it('keeps play live past 90 minutes and records automatic full time at the three-hour cap', async () => {
    const state = createFixtureState();
    const match = state.matches[0]!;
    match.hostId = state.currentUserId;
    match.awaySquad = null;
    match.status = 'locked';
    match.durationMin = 180;
    match.endedAt = null;
    const kickoff = new Date(state.now.getTime() - 120 * 60_000);
    match.kickoffAt = kickoff.toISOString();
    const api = createMockApi(state);
    expect((await api.getMatch(match.id)).status).toBe('live');
    api.advanceTo(new Date(kickoff.getTime() + 190 * 60_000));
    const finished = await api.getMatch(match.id);
    expect(finished.status).toBe('completed');
    expect(finished.endedAt).toBe(new Date(kickoff.getTime() + 180 * 60_000).toISOString());
  });
});
