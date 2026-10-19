import { describe, expect, it } from 'vitest';
import { createMockApi, createReviewFixtureState, FIXTURE_ANCHOR } from '@campus-ball/shared/mock';
import { recapDayRating } from './recap-rating';

async function fixture() {
  const state = createReviewFixtureState(FIXTURE_ANCHOR);
  const completed = state.matches.find(match => match.status === 'completed' && !match.awaySquad)!;
  const match = await createMockApi(state).getMatch(completed.id);
  const playerId = match.players[0]!.id;
  return { match: { ...match, recapRatings: [{ playerId, dayRating: 82 }] }, playerId };
}

describe('Recap match score display', () => {
  it('uses the released match aggregate, never the current profile rating', async () => {
    const { match, playerId } = await fixture();
    expect(recapDayRating(match, playerId, FIXTURE_ANCHOR)).toBe(82);
    expect(recapDayRating({ ...match, recapRatings: [] }, playerId, FIXTURE_ANCHOR)).toBeUndefined();
    expect(recapDayRating({ ...match, recapRatings: undefined }, playerId, FIXTURE_ANCHOR)).toBeUndefined();
  });

  it('hides even a supplied aggregate without a real reveal or on unfinished/cancelled matches', async () => {
    const { match, playerId } = await fixture();
    for (const ratingsRevealedAt of [null, undefined, 'invalid', new Date(FIXTURE_ANCHOR.getTime() + 1).toISOString()]) {
      expect(recapDayRating({ ...match, ratingsRevealedAt }, playerId, FIXTURE_ANCHOR)).toBeUndefined();
    }
    for (const status of ['live', 'cancelled'] as const) {
      expect(recapDayRating({ ...match, status }, playerId, FIXTURE_ANCHOR)).toBeUndefined();
    }
  });

  it.each([19, 101, 8.2, NaN])('does not mistake an invalid value or old ten-point score %s for a whole day rating', async dayRating => {
    const { match, playerId } = await fixture();
    expect(recapDayRating({ ...match, recapRatings: [{ playerId, dayRating }] }, playerId, FIXTURE_ANCHOR)).toBeUndefined();
  });
});
