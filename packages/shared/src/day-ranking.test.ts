import { describe, expect, it } from 'vitest';
import { buildDayRanking, type DayRankingCandidate } from './day-ranking';
import { matchDetailSchema, myProfileSchema, updateProfileInput } from './contract';
import { createMockApi, createReviewFixtureState, FIXTURE_ANCHOR } from './mock';

const candidate = (id: string, score = 8): DayRankingCandidate => ({ matchPlayerId: id, userId: id, displayName: `Player ${id}`, score, raterCount: 3, played: true });
describe('day ranking projection', () => {
  it('keeps competition ties and places after redaction, and puts insufficient ratings last', () => {
    const rows = buildDayRanking([candidate('a', 9), { ...candidate('b', 9), showDayRating: false }, candidate('c', 8),
      { ...candidate('d', 10), raterCount: 1 }, { ...candidate('e'), raterCount: 0 }, { ...candidate('f'), played: false }], 'b');
    expect(rows.map(row => [row.rank, row.score])).toEqual([[1, 9], [1, 9], [3, 8], [null, null]]);
    expect(rows[1]).toMatchObject({ hidden: true, isViewer: true });
    expect(buildDayRanking([{ ...candidate('b', 9), showDayRating: false }], 'a')[0]).toMatchObject({ rank: 1, score: null, hidden: true });
  });
  it('validates only boolean preference updates and accepts older contracts without new fields', async () => {
    expect(updateProfileInput.safeParse({ showDayRating: 'false' }).success).toBe(false);
    expect(updateProfileInput.parse({ showDayRating: false })).toEqual({ showDayRating: false });
    const api = createMockApi(createReviewFixtureState(FIXTURE_ANCHOR));
    const me = await api.me();
    const { showDayRating: _setting, ...legacyProfile } = me;
    expect(myProfileSchema.safeParse(legacyProfile).success).toBe(true);
    expect((await api.updateProfile({ showDayRating: false })).showDayRating).toBe(false);
    expect(await api.getPlayer(me.id)).not.toHaveProperty('showDayRating');
    expect(await api.listPlayers()).not.toContainEqual(expect.objectContaining({ showDayRating: false }));
    const match = await api.getMatchBySlug('review-squad-completed');
    const { dayRanking: _ranking, ...legacyMatch } = match;
    expect(matchDetailSchema.safeParse(legacyMatch).success).toBe(true);
  });
});
