import { describe, expect, it } from 'vitest';
import { createFixtureState, createMockApi } from './index';

function world() {
  const seed = createFixtureState();
  const match = seed.matches.find(row => row.hostId === seed.currentUserId);
  if (!match) throw new Error('Missing hosted fixture');
  const roster = match.players.filter(player => player.userId).slice(0, 3);
  const [rater, peer, late] = roster;
  if (!rater?.userId || !peer?.userId || !late?.userId) throw new Error('Missing account-backed peers');
  seed.currentUserId = rater.userId;
  seed.matches = [match];
  match.players = roster;
  const kickoff = new Date(seed.now.getTime() - 3 * 60 * 60_000).toISOString();
  const first = new Date(seed.now.getTime() - 60_000).toISOString();
  const available = new Date(seed.now.getTime() - 30_000).toISOString();
  match.kickoffAt = kickoff; match.endedAt = new Date(seed.now.getTime() - 2 * 60 * 60_000).toISOString();
  match.status = 'completed'; match.durationMin = 60; match.awaySquad = null; match.opponentResponse = null;
  const squad = seed.squads.find(row => row.id === match.squad.id);
  if (!squad) throw new Error('Missing squad');
  squad.memberIds = [rater.userId, peer.userId, late.userId];
  seed.squads = [squad];
  for (const player of roster) { player.checkedInAt = kickoff; player.attendance = 'present'; player.squadId = squad.id; }
  late.checkedInAt = available;
  seed.ratings = [
    { matchId: match.id, raterId: rater.userId, rateeId: peer.userId, stars: 4, overall: 80, submittedAt: first },
    { matchId: match.id, raterId: peer.userId, rateeId: rater.userId, stars: 4, overall: 80, submittedAt: first },
    { matchId: match.id, raterId: late.userId, rateeId: rater.userId, stars: 4, overall: 80, submittedAt: seed.now.toISOString() },
  ];
  seed.ratingScreenSeen = [{ matchId: match.id, userId: peer.userId, candidateUserIds: [late.userId], at: available }];
  delete seed.ratingsRevealedAt[match.id];
  return { seed, match, rater, peer, late };
}

function crossSquadWorld() {
  const w = world();
  const home = w.seed.squads[0]!;
  const away = { ...home, id: '60000000-0000-4000-8000-000000000099',
    name: 'Visitors', handle: 'visitors', createdBy: w.late.userId!,
    memberIds: [w.late.userId!], memberRoles: {} };
  home.memberIds = [w.rater.userId!, w.peer.userId!];
  w.seed.squads.push(away);
  w.match.awaySquad = { id: away.id, name: away.name, crest: away.crest, timezone: away.timezone };
  w.match.opponentResponse = { status: 'accepted', respondedAt: w.match.kickoffAt };
  w.late.squadId = away.id;
  for (const player of w.seed.players) player.allowCrossSquadRatings = true;
  return w;
}

describe('#385 mock early reveal parity', () => {
  it.each(['outgoing', 'incoming'] as const)('does not wait for a late candidate hidden by an %s block', async direction => {
    const { seed, match, late } = crossSquadWorld();
    const api = createMockApi(seed, direction === 'outgoing' ? {
      userBlocks: [{ blockedUserId: late.userId!, displayName: 'Late player', createdAt: seed.now.toISOString() }],
    } : { blockedByUserIds: [late.userId!] });
    await api.revealRatings(match.id, { onlyIfEveryoneRated: true });
    expect((await api.getMatch(match.id)).viewer.canRate).toBe(false);
  });
  it('applies the viewer block symmetrically when the viewer is the late candidate', async () => {
    const { seed, match, rater, late } = crossSquadWorld();
    seed.currentUserId = late.userId!;
    const api = createMockApi(seed, { blockedByUserIds: [rater.userId!] });
    await api.revealRatings(match.id, { onlyIfEveryoneRated: true });
    expect((await api.getMatch(match.id)).viewer.canRate).toBe(false);
  });
  it('still waits for an unrelated rater who has not seen the late candidate', async () => {
    const { seed, match, late } = crossSquadWorld();
    seed.ratingScreenSeen = [];
    const api = createMockApi(seed, { blockedByUserIds: [late.userId!] });
    await api.revealRatings(match.id, { onlyIfEveryoneRated: true });
    expect((await api.getMatch(match.id)).viewer.canRate).toBe(true);
  });
  it('waits on unseen late candidates; only a marked screen load acknowledges them', async () => {
    const { seed, match } = world();
    const api = createMockApi(seed);
    await api.revealRatings(match.id, { onlyIfEveryoneRated: true });
    expect((await api.getMatch(match.id)).viewer.canRate).toBe(true);
    expect((await api.getMatch(match.id, undefined, { ratingScreen: true })).viewer.canRate).toBe(false);
  });
  it('accepts rating the late player instead, without resetting the first-submission time on an edit', async () => {
    const { seed, match, peer, late } = world();
    const api = createMockApi(seed);
    await api.ratePlayer(match.id, peer.id, { stars: 3 });
    expect((await api.getMatch(match.id)).viewer.canRate).toBe(true);
    await api.ratePlayer(match.id, late.id, { stars: 4 });
    expect((await api.getMatch(match.id)).viewer.canRate).toBe(false);
  });
  it('keeps scheduled reveal independent of receipts', async () => {
    const { seed, match } = world();
    const api = createMockApi(seed);
    api.advanceTo(new Date(seed.now.getTime() + 25 * 60 * 60_000));
    await api.revealRatings(match.id);
    expect((await api.getMatch(match.id)).viewer.canRate).toBe(false);
  });
  it('retains ordinary early reveal when no candidate became available later', async () => {
    const { seed, match, late } = world();
    late.checkedInAt = match.kickoffAt;
    const api = createMockApi(seed);
    await api.revealRatings(match.id, { onlyIfEveryoneRated: true });
    expect((await api.getMatch(match.id)).viewer.canRate).toBe(false);
  });
});
