import { DEMO_AVATAR, demoAvatarFromUrl } from '../avatar';
import { describe, expect, it } from 'vitest';

import { createFixtureState } from './fixtures';

describe('fixture avatars', () => {
  it('assigns every fictional roster member one distinct bundled identity', () => {
    const state = createFixtureState();
    const avatars = state.players.map((player) => demoAvatarFromUrl(player.avatarUrl));

    expect(avatars).toEqual([...DEMO_AVATAR]);
    expect(new Set(avatars).size).toBe(DEMO_AVATAR.length);
  });

  it('carries the same identity from player cards into match rosters', () => {
    const state = createFixtureState();
    const byId = new Map(state.players.map((player) => [player.id, player.avatarUrl]));

    for (const match of state.matches) {
      for (const player of match.players) {
        if (player.userId !== null) expect(player.avatarUrl).toBe(byId.get(player.userId));
      }
    }
  });
});
