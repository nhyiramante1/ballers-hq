import { describe, expect, it } from 'vitest';
import { createRevealPreviewApi } from './reveal-preview-api';

describe('actual-app reveal preview fixtures', () => {
  it('uses an isolated mock API with one finished, revealed match', async () => {
    const api = createRevealPreviewApi();
    const matches = await api.listMatches();
    expect(matches).toHaveLength(1);
    const match = await api.getMatch(matches[0].id);
    expect(match.title).toBe('EZ DUB');
    expect(match.status).toBe('settled');
    expect(match.result).toMatchObject({ status: 'final', homeScore: 3, awayScore: 1 });
    expect(match.viewer.canRate).toBe(false);
    expect(match.ratingReceived).toEqual({ status: 'revealed', averageStars: 3.7, raterNames: ['Marcus Hale', 'Theo Brandt', 'Riley Chen', 'Jordan Brooks'] });
    expect(await api.me()).toMatchObject({ displayName: 'Alex Parker' });
  });
});
