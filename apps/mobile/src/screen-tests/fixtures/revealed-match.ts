import type { MatchDetail } from '@campus-ball/shared/contract';
import { createMockApi, createReviewFixtureState } from '@campus-ball/shared/mock';

export function createRevealedMatchApi(anchor = new Date()) {
  const state = createReviewFixtureState(anchor);
  const viewer = state.players.find(player => player.id === state.currentUserId);
  if (viewer) {
    viewer.displayName = 'Alex Parker';
    viewer.nickname = 'AP';
    viewer.jerseyNo = 9;
  }
  const api = createMockApi(state);
  const getMatch = api.getMatch.bind(api);
  function project(match: MatchDetail): MatchDetail {
    return {
      ...match,
      title: 'EZ DUB',
      status: 'settled',
      roles: [],
      squad: { ...match.squad, name: 'Jama Black Stars' },
      awaySquad: match.awaySquad ? { ...match.awaySquad, name: 'Caucasian Invasion' } : null,
      result: {
        reportClosesAt: match.kickoffAt,
        revision: 1,
        reportedAt: match.kickoffAt,
        challengeClosesAt: null,
        ...match.result,
        status: 'final',
        homeScore: 3,
        awayScore: 1,
        outcome: 'home_win',
      },
      ratingReceived: { status: 'revealed', averageStars: 3.7, raterNames: ['Marcus Hale', 'Theo Brandt', 'Riley Chen', 'Jordan Brooks'] },
      viewer: { ...match.viewer, hasRatedTeammates: true, ratingsReceivedCount: 4, canRate: false },
    };
  }
  return {
    ...api,
    getMatch: async (id: string) => project(await getMatch(id)),
    listMatches: async () => {
      const matches = await api.listMatches();
      const match = matches.find(candidate => candidate.slug === 'review-squad-completed');
      return match ? [project(await getMatch(match.id))] : [];
    },
  };
}
