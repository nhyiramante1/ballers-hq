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
});
