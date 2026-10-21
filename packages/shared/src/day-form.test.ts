import { describe, expect, it } from 'vitest';
import { buildDayRanking, dayFormDirection, dayRankingForMatch } from './day-ranking';
import { ratingStarsToEngineScore } from './rating';
import { createMockApi, createReviewFixtureState } from './mock';
import { matchDetailSchema } from './contract';

const now = new Date('2026-10-21T22:00Z');
const player = { id: 'player', userId: 'user', displayName: 'Player', isVerified: true, checkedInAt: null, attendance: 'present' as const };
const match = { status: 'settled' as const, ratingsRevealedAt: now.toISOString(), players: [player] };
const ratings = ['a', 'b', 'c'].map(raterId => ({ raterId, rateeId: 'user', overall: ratingStarsToEngineScore(4) }));

describe('day form on the engine scale', () => {
  it('shows UP for a displayed 80 versus overall 83, using 86.75 engine points', () => {
    expect(dayRankingForMatch(match, ratings, null, undefined, undefined, now,
      new Map([['user', { matchScore: null, overall: 83 }]]))?.[0]).toMatchObject({ score: 8, formDirection: 'up' });
  });
  it.each([82.5, 83, 83.5])('has no direction inside the inclusive half-point band (%s)', score => {
    expect(dayFormDirection(score, 83)).toBeNull();
  });
  it('compares unrounded scores, and safely withholds unknown inputs', () => {
    expect(dayFormDirection(83.50001, 83)).toBe('up');
    expect(dayFormDirection(82.49999, 83)).toBe('down');
    for (const value of [null, undefined, NaN, Infinity]) {
      expect(dayFormDirection(value, 83)).toBeNull(); expect(dayFormDirection(83, value)).toBeNull();
    }
  });
  it('uses the settled engine input including lateness instead of the raw four-star score', () => {
    expect(dayRankingForMatch(match, ratings, null, undefined, new Map([['user', 65]]), now,
      new Map([['user', { matchScore: 77, overall: 83 }]]))?.[0]).toMatchObject({ score: 6.5, formDirection: 'down' });
  });
  it('redacts direction even for the owner of a hidden score and for unqualified rows', () => {
    const candidate = { matchPlayerId: 'player', userId: 'user', displayName: 'Player', score: 8, engineScore: 86.75, overallRating: 83, raterCount: 3, played: true };
    expect(buildDayRanking([{ ...candidate, showDayRating: false }], 'user')[0]).toMatchObject({ hidden: true, score: 8, formDirection: null });
    expect(buildDayRanking([{ ...candidate, showDayRating: false }], null)[0]).toMatchObject({ hidden: true, score: null, formDirection: null });
    expect(buildDayRanking([{ ...candidate, raterCount: 1 }], null)[0]).toMatchObject({ score: null, formDirection: null });
  });
});

describe('mock form baseline', () => {
  function world() {
    const state = createReviewFixtureState(now), game = state.matches.find(row => row.slug === 'review-squad-completed')!;
    const userId = state.currentUserId;
    game.status = 'settled'; game.players = game.players.map(p => ({ ...p, isVerified: true, attendance: 'present' }));
    state.ratingsRevealedAt[game.id] = now.toISOString();
    state.ratings = game.players.filter(p => p.userId && p.userId !== userId).slice(0, 3).map(p => ({ matchId: game.id, raterId: p.userId!, rateeId: userId, stars: 4, overall: 86.75 }));
    state.players.find(p => p.id === userId)!.rating = 83;
    return { state, game, userId };
  }
  it('falls back to current overall only without a saved history row', async () => {
    const { state, game } = world();
    const detail = matchDetailSchema.parse(await createMockApi(state).getMatch(game.id));
    const row = detail.dayRanking?.find(r => r.isViewer);
    expect(row).toMatchObject({ score: 8, formDirection: 'up' });
  });
  it('keeps the saved baseline when the current rating has since risen', async () => {
    const { state, game, userId } = world();
    state.players.find(p => p.id === userId)!.rating = 95;
    state.ratingHistory = [{ matchId: game.id, userId, before: 83, matchScore: 86.75 }];
    const api = createMockApi(state);
    expect((await api.getMatch(game.id)).dayRanking?.find(r => r.isViewer)).toMatchObject({ score: 8, formDirection: 'up' });
    expect((await api.getMatch(game.id)).dayRanking?.find(r => r.isViewer)?.formDirection).toBe('up');
    expect((await api.updateProfile({ showDayRating: false })).showDayRating).toBe(false);
    expect((await api.getMatch(game.id)).dayRanking?.find(r => r.isViewer)).toMatchObject({ hidden: true, formDirection: null });
    expect(await api.me()).not.toHaveProperty('ratingHistory');
  });
});
