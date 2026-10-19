import { describe, expect, it } from 'vitest';
import { createMockApi, createReviewFixtureState, FIXTURE_ANCHOR } from '../mock';
import { recapRatingsForMatch, settledRecapDayScores } from './recap';
import { projectSquadMatchDetail } from '../squad/settings';
import { engineScoreToRatingStars } from './index';

async function fixture() {
  const state = createReviewFixtureState(FIXTURE_ANCHOR);
  const completed = state.matches.find(match => match.status === 'completed' && !match.awaySquad)!;
  const match = await createMockApi(state).getMatch(completed.id);
  const player = match.players.find(player => player.userId === state.currentUserId)!;
  const ratings = ['one', 'two', 'three'].map(raterId => ({ raterId, rateeId: player.userId!, stars: 4.1 }));
  return { match, player, ratings, state };
}

describe('aggregate-only recap ratings', () => {
  it('returns a whole match score with no rater identities or individual scores', async () => {
    const { match, player, ratings } = await fixture();
    expect(recapRatingsForMatch(match, ratings, undefined, FIXTURE_ANCHOR)).toEqual([{ playerId: player.id, dayRating: 82 }]);
  });

  it('requires the actual reveal, not its scheduled deadline or finished status alone', async () => {
    const { match, ratings } = await fixture();
    for (const ratingsRevealedAt of [null, undefined, 'invalid', new Date(FIXTURE_ANCHOR.getTime() + 1).toISOString()]) {
      expect(recapRatingsForMatch({ ...match, ratingsRevealedAt }, ratings, undefined, FIXTURE_ANCHOR)).toEqual([]);
    }
    for (const status of ['live', 'cancelled', 'locked'] as const) {
      expect(recapRatingsForMatch({ ...match, status }, ratings, undefined, FIXTURE_ANCHOR)).toEqual([]);
    }
  });

  it('counts distinct non-self raters and gates each player separately', async () => {
    const { match, player, ratings } = await fixture();
    const other = match.players.find(candidate => candidate.userId && candidate.userId !== player.userId)!;
    const all = [...ratings, ...ratings.slice(0, 2).map(rating => ({ ...rating, rateeId: other.userId! })),
      { raterId: other.userId!, rateeId: other.userId!, stars: 5 },
      { ...ratings[0]!, rateeId: other.userId! }];
    expect(recapRatingsForMatch(match, all, undefined, FIXTURE_ANCHOR)).toEqual([{ playerId: player.id, dayRating: 82 }]);
    expect(recapRatingsForMatch(match, [ratings[0]!, ratings[0]!, ratings[1]!], undefined, FIXTURE_ANCHOR)).toEqual([]);
  });

  it('never rates an unverified row, accountless guest or absent player', async () => {
    const { match, player, ratings } = await fixture();
    for (const overrides of [{ isVerified: false }, { userId: null }, { checkedInAt: null, attendance: 'no_show' as const }]) {
      expect(recapRatingsForMatch({ ...match, players: [{ ...player, ...overrides }] }, ratings, undefined, FIXTURE_ANCHOR)).toEqual([]);
    }
  });

  it('uses the latest per-player settled correction without losing unchanged players or bypassing threshold', async () => {
    const { match, player, ratings } = await fixture();
    const scores = settledRecapDayScores([
      { revision: 2, players: { [player.userId!]: { adjustedDayScore: 73.4 } } },
      { revision: 1, players: { [player.userId!]: { adjustedDayScore: 76 }, unchanged: { adjustedDayScore: 88 } } },
      { revision: 99, players: { [player.userId!]: { adjustedDayScore: 101 } } },
      { unrelated: true },
    ]);
    expect(scores.get('unchanged')).toBe(88);
    expect(recapRatingsForMatch(match, ratings, scores, FIXTURE_ANCHOR)).toEqual([{ playerId: player.id, dayRating: 73 }]);
    expect(recapRatingsForMatch(match, ratings.slice(0, 2), scores, FIXTURE_ANCHOR)).toEqual([]);
  });

  it('returns the same aggregates in the actual mock detail and omits them from summaries', async () => {
    const { match, state } = await fixture();
    const api = createMockApi(state);
    const expected = recapRatingsForMatch(match, state.ratings.filter(rating => rating.matchId === match.id)
      .map(rating => ({ ...rating, stars: engineScoreToRatingStars(rating.overall) })), undefined, FIXTURE_ANCHOR);
    expect((await api.getMatch(match.id)).recapRatings).toEqual(expected);
    expect((await api.listMatches()).find(candidate => candidate.id === match.id)).not.toHaveProperty('recapRatings');
    state.ratingsRevealedAt = {};
    expect((await createMockApi(state).getMatch(match.id)).recapRatings).toEqual([]);
  });

  it('does not leak private-side ratings or account ids to a neutral organiser', async () => {
    const { match, player } = await fixture();
    const awayPlayer = match.players.find(candidate => candidate.id !== player.id)!;
    const awayId = match.awaySquad?.id ?? 'away';
    const detail = { ...match, awaySquad: { ...match.squad, id: awayId },
      players: [{ ...player, squadId: match.squad.id }, { ...awayPlayer, squadId: awayId }],
      recapRatings: [{ playerId: player.id, dayRating: 82 }, { playerId: awayPlayer.id, dayRating: 90 }],
      squadMatchSettings: { homeMinPlayers: 2, awayMinPlayers: 2, homeConfirmed: 2, awayConfirmed: 2,
        homeSharesLineup: true, awaySharesLineup: false, revision: 1 } };
    const args = { context: { viewerSquadId: match.squad.id, selectionNeeded: false }, homeSource: null, awaySource: null };
    expect(projectSquadMatchDetail(detail, args).recapRatings).toEqual([{ playerId: player.id, dayRating: 82 }]);
    expect(projectSquadMatchDetail({ ...detail, viewer: { ...detail.viewer, isOrganizer: true } }, args).recapRatings).toEqual([]);
  });
});
