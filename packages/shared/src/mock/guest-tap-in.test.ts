import { describe, expect, it } from 'vitest';

import { createFixtureState, createMockApi } from './index';

describe('mock guest tap-in metadata', () => {
  it('accepts name alone and carries optional shirt metadata into the private lineup read', async () => {
    const state = createFixtureState();
    const match = state.matches[0];
    if (!match) throw new Error('Missing fixture match');
    const api = createMockApi(state);

    await expect(api.tapInAsGuest(match.slug, { name: 'Name Only' })).resolves.toBeDefined();
    await api.tapInAsGuest(match.slug, {
      name: 'Metadata Guest',
      jerseyNo: 19,
      preferredPosition: 'fwd',
    });

    const detail = await api.getMatchBySlug(match.slug);
    expect(detail.players.find((player) => player.displayName === 'Metadata Guest'))
      .toMatchObject({ jerseyNo: 19, preferredPositions: ['fwd'] });
  });

  it('uses the contract bounds for optional shirt numbers', async () => {
    const state = createFixtureState();
    const match = state.matches[0];
    if (!match) throw new Error('Missing fixture match');

    await expect(createMockApi(state).tapInAsGuest(match.slug, {
      name: 'Guest Forward',
      jerseyNo: 100,
    })).rejects.toMatchObject({ code: 'validation_failed' });
  });
});
