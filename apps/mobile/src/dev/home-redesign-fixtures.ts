/** #268 design-only data. Built from the app's real mock API; never reads a live account. */
import type { MatchDetail, MyProfile } from '@campus-ball/shared/contract';
import { createMockApi, createReviewFixtureState } from '@campus-ball/shared/mock';

export type HomeDesignScene = 'squad' | 'intra' | 'unplayed' | 'history';
export type HomeDesignFixtures = {
  viewer: MyProfile;
  latest: MatchDetail;
  current: MatchDetail;
  revealed: MatchDetail;
  history: MatchDetail[];
  notPlayedId: string;
};

export async function homeDesignFixtures(scene: HomeDesignScene): Promise<HomeDesignFixtures> {
  const now = new Date();
  const api = createMockApi(createReviewFixtureState(now));
  const summaries = await api.listMatches();
  const details = await Promise.all(summaries.map(match => api.getMatch(match.id)));
  const squad = details.find(match => match.awaySquad != null && match.players.length > 4)!;
  const ordinary = details.find(match => match.awaySquad == null && match.players.length > 2)!;
  const viewer = await api.me();
  const at = (minutes: number) => new Date(now.getTime() + minutes * 60_000).toISOString();
  const completed = (base: MatchDetail, id: string, minutes: number): MatchDetail => ({
    ...base, id, slug: `design-${id}`, status: 'completed', title: null,
    kickoffAt: at(minutes - 90), endedAt: at(minutes), ratingsRevealedAt: null,
    counts: { ...base.counts, confirmed: base.players.length, checkedIn: base.players.length },
    players: base.players.map(player => ({ ...player, attendance: 'present', checkedInAt: at(minutes - 80) })),
    viewer: { ...base.viewer, rsvp: 'in', attendance: 'present', hasCheckedIn: true, canRate: true,
      hasRatedTeammates: false, hasRatingCandidates: true, hasVotedMvp: false, ratingsReceivedCount: 3 },
  });
  const latest = completed(scene === 'intra' ? ordinary : squad, 'latest-played', -120);
  latest.result = { status: 'final', reportClosesAt: at(-120), revision: 1, outcome: 'home_win',
    forfeitedSide: null, homeScore: 3, awayScore: 1, reportedAt: at(-120), challengeClosesAt: at(-60),
    disputeWindowOpen: false, disputedBySide: null, forfeitSuggestedFor: [] };
  if (scene === 'intra') { latest.awaySquad = null; latest.opponentName = null; latest.result = null; latest.title = 'EZ DUB'; }
  const revealed = { ...completed(squad, 'earlier-reveal', -1500), status: 'settled',
    ratingsRevealedAt: at(-60),
    viewer: { ...squad.viewer, attendance: 'present', hasCheckedIn: true, hasRatedTeammates: true, canRate: false },
  } satisfies MatchDetail;
  const current: MatchDetail = {
    ...squad, id: 'current-match', slug: 'design-current', status: scene === 'squad' ? 'live' : 'locked',
    title: null, kickoffAt: at(scene === 'squad' ? -15 : 1440), endedAt: null,
    viewer: { ...squad.viewer, rsvp: 'in', hasCheckedIn: false, attendance: 'unknown', canRate: false },
  };
  const notPlayedId = 'not-played';
  const unplayed: MatchDetail = {
    ...completed(ordinary, notPlayedId, -30), status: 'settled', result: null, ratingsRevealedAt: null,
    players: ordinary.players.slice(0, 2).map(player => ({ ...player, attendance: 'no_show', checkedInAt: null })),
    counts: { ...ordinary.counts, confirmed: 2, checkedIn: 0 },
    viewer: { ...ordinary.viewer, rsvp: 'in', attendance: 'no_show', hasCheckedIn: false, canRate: false },
  };
  const count = scene === 'history' ? 25 : 5;
  const past = Array.from({ length: count }, (_, index) => ({
    ...completed(index % 2 ? ordinary : squad, `past-${index + 1}`, -(index + 2) * 1440),
    status: 'settled' as const,
    viewer: { ...squad.viewer, hasCheckedIn: true, attendance: 'present' as const, hasRatedTeammates: true, canRate: false },
  }));
  return { viewer: { ...viewer, matchesPlayed: count + 2, showRate: 1 }, latest, current, revealed, history: [
    ...(scene === 'unplayed' ? [unplayed] : []), revealed, ...past,
  ], notPlayedId };
}
