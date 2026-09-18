import { describe, expect, it } from 'vitest';

import { createFixtureState, createMockApi } from './index';

describe('mock moderation', () => {
  it('keeps reports session-bound and idempotent while open', async () => {
    const state = createFixtureState();
    const api = createMockApi(state);
    const targetId = state.players.find((player) => player.id !== state.currentUserId)!.id;
    const input = { targetType: 'user' as const, targetId, category: 'harassment' as const };

    const first = await api.createModerationReport(input);
    const second = await api.createModerationReport(input);

    expect(second.id).toBe(first.id);
    expect(first.reporterId).toBe(state.currentUserId);
  });

  it('reports a match with a server-owned title snapshot', async () => {
    const state = createFixtureState();
    const target = state.matches[0]!;
    target.title = 'Friday under the lights';
    const api = createMockApi(state);

    const report = await api.createModerationReport({
      targetType: 'match', targetId: target.id, category: 'abusive_content',
    });

    expect(report).toMatchObject({
      targetType: 'match', targetId: target.id, targetLabel: 'Friday under the lights',
    });
  });

  it('blocks idempotently and supports unblocking', async () => {
    const state = createFixtureState();
    const api = createMockApi(state);
    const targetId = state.players.find((player) => player.id !== state.currentUserId)!.id;

    const first = await api.blockUser(targetId);
    const second = await api.blockUser(targetId);
    expect(second).toEqual(first);
    expect(first.displayName).toBe(
      state.players.find((player) => player.id === targetId)?.displayName,
    );
    expect(await api.listUserBlocks()).toEqual([first]);

    await api.unblockUser(targetId);
    expect(await api.listUserBlocks()).toEqual([]);
  });

  it('resolves a blocked player name from the current player record', async () => {
    const state = createFixtureState();
    const target = state.players.find((player) => player.id !== state.currentUserId)!;
    const blockedAt = target.displayName;
    target.displayName = 'Renamed Person';
    const api = createMockApi(state, {
      userBlocks: [{
        blockedUserId: target.id,
        displayName: blockedAt,
        createdAt: '2026-09-07T12:00:00.000Z',
      }],
    });

    await expect(api.listUserBlocks()).resolves.toEqual([{
      blockedUserId: target.id,
      displayName: 'Renamed Person',
      createdAt: '2026-09-07T12:00:00.000Z',
    }]);
  });
});
