import { DEMO_AVATAR, demoAvatarFromUrl } from '../avatar';
import { describe, expect, it } from 'vitest';

import { createFixtureState, createReviewFixtureState } from './fixtures';

describe('fixture avatars', () => {
  /**
   * **One face, one person.** The list used to be exactly the base roster, so the test could compare
   * the two directly. Since 2026-09-22 it also carries the six extra players and the three a
   * reviewer meets in search, who until then borrowed base players' photographs — which is how the
   * demo could show the same person on both sides of one pitch.
   */
  it('assigns every fictional roster member a bundled identity of their own', () => {
    const avatars = createFixtureState().players.map((player) => demoAvatarFromUrl(player.avatarUrl));

    expect(avatars.every((avatar) => avatar !== null)).toBe(true);
    expect(avatars.every((avatar) => DEMO_AVATAR.includes(avatar!))).toBe(true);
    expect(new Set(avatars).size).toBe(avatars.length);
  });

  it('never shows one face twice across the whole review world', () => {
    const players = createReviewFixtureState(new Date('2026-09-22T18:00:00.000Z')).players;
    const avatars = players.map((player) => demoAvatarFromUrl(player.avatarUrl));

    // Everybody with an account has one, and no two people share it.
    expect(avatars.every((avatar) => avatar !== null)).toBe(true);
    expect(new Set(avatars).size).toBe(players.length);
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
