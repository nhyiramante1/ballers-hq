import { describe, expect, it } from 'vitest';
import { createMockApi, createReviewFixtureState } from './index';
import { DAY_RATING_AVERAGING, ENGINE_POINTS_PER_STAR, revealedDayScore } from '../rating';

/** #328 in the mock: the demo and the screen tests see the rule exactly as production does. */
const now = new Date('2026-10-21T22:00Z');
function world(scores: readonly number[] = [93, 93, 50]) {
  const seed = createReviewFixtureState(now), match = seed.matches.find(row => row.slug === 'review-squad-completed')!;
  const kickoff = new Date(now.getTime() - 28 * 60 * 60_000), at = (min: number) => new Date(kickoff.getTime() + min * 60_000).toISOString();
  match.kickoffAt = kickoff.toISOString(); match.durationMin = 90; match.endedAt = at(90); match.status = 'completed';
  delete seed.ratingsRevealedAt[match.id];
  // On time, so no lateness deduction blurs the averaging under test.
  const own = match.players.find(row => row.userId === seed.currentUserId)!;
  own.checkedInAt = at(0); own.attendance = 'present'; own.firstCommittedAt = at(-60); own.isVerified = true;
  seed.ratings = seed.ratings.filter(row => row.matchId !== match.id);
  const raters = match.players.filter(row => row.userId && row.userId !== seed.currentUserId).slice(0, scores.length);
  seed.ratings.push(...raters.map((row, index) => ({ matchId: match.id, raterId: row.userId!, rateeId: seed.currentUserId, stars: 0, overall: scores[index]! })));
  return { seed, match };
}

describe('#328 mock reveal applies and records the median-anchored rule', () => {
  it('caps one grudge at a star below the median, on every surface the player reads', async () => {
    const { seed, match } = world();
    const api = createMockApi(seed);
    await api.revealRatings(match.id);
    const audit = api.listLatenessAudits(match.id)[seed.currentUserId]!;
    const robust = (93 + 93 + (93 - ENGINE_POINTS_PER_STAR)) / 3;
    expect(audit).toMatchObject({ averaging: DAY_RATING_AVERAGING, penalty: 0 });
    expect(audit.rawEngineScore).toBeCloseTo(robust, 9);
    const detail = await api.getMatch(match.id);
    expect(detail.ratingReceived).toMatchObject({ status: 'revealed', averageStars: 4.2 });
    expect(revealedDayScore(detail.ratingReceived)).toBeCloseTo(audit.adjustedDayScore, 9);
    expect(Math.round(audit.adjustedDayScore)).toBeGreaterThanOrEqual(83);
    expect(detail.dayRanking?.find(row => row.isViewer)?.score).toBeCloseTo(audit.adjustedDayScore / 10, 9);
    const ownRow = detail.players.find(row => row.userId === seed.currentUserId)!;
    expect(detail.recapRatings?.find(row => row.playerId === ownRow.id)?.dayRating).toBe(Math.round(audit.adjustedDayScore));
  });

  it('leaves an already-revealed game on the plain mean', async () => {
    const { seed, match } = world();
    seed.ratingsRevealedAt[match.id] = now.toISOString();
    const api = createMockApi(seed);
    await api.revealRatings(match.id);
    expect(api.listLatenessAudits(match.id)).toEqual({});
    const detail = await api.getMatch(match.id);
    // (4.5 + 4.5 + 1) / 3 = 3.33 stars: the number this game showed before #328.
    expect(detail.ratingReceived).toMatchObject({ status: 'revealed', averageStars: 3.3 });
    expect(detail.dayRanking?.find(row => row.isViewer)?.score).toBe(6.6);
  });
});
