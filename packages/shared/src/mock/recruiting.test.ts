import { expect, it } from 'vitest';
import { createMockApi } from './index';
import { createReviewFixtureState } from './fixtures';

it('stops supplying reward credit and badges when qualified recruits leave every squad', async () => {
  const state = createReviewFixtureState();
  state.now = new Date('2026-10-24T20:00:00Z');
  const id = state.currentUserId;
  const recruits = state.players.filter(player => player.id !== id).slice(0, 2);
  if (recruits.length !== 2) throw new Error('Missing recruit fixtures');
  state.referralData = { codes: { [id]: 'ABC234' }, accountCreatedAt: {}, attempts: {},
    rows: recruits.map(player => ({ referrerUserId: id, referredUserId: player.id,
      createdAt: '2026-10-24T12:00:00Z', qualifiedAt: '2026-10-24T12:00:00Z' })) };
  expect((await createMockApi(state).me()).recruiting?.qualifiedCount).toBe(2);
  state.displayedBadges = { [id]: 'recruiter' };
  const firstSquad = state.squads.find(squad => squad.memberIds.includes(recruits[0]!.id))!;
  const extra = state.squads.find(squad => squad.id !== firstSquad.id)!;
  if (!extra.memberIds.includes(recruits[0]!.id)) extra.memberIds.push(recruits[0]!.id);
  firstSquad.memberIds = firstSquad.memberIds.filter(member => member !== recruits[0]!.id);
  expect((await createMockApi(state).me()).recruiting?.qualifiedCount).toBe(2);
  const left = new Set(recruits.map(player => player.id));
  for (const squad of state.squads) squad.memberIds = squad.memberIds.filter(member => !left.has(member));
  const after = await createMockApi(state).me();
  expect(after.recruiting?.qualifiedCount).toBe(0);
  expect(after.recruiting?.earnedBadges).not.toContain('recruiter');
  expect(after.displayedBadge).not.toBe('recruiter');
});

it('mirrors the two-recruit badge, persisted choice and active-account exclusions in the mock', async () => {
  const state = createReviewFixtureState();
  state.now = new Date('2026-10-24T20:00:00Z');
  const id = state.currentUserId;
  const other = state.players.filter(player => player.id !== id).slice(0, 2);
  const me = state.players.find(player => player.id === id)!;
  me.isFoundingMember = true; me.ogBadgeRevealedAt = '2026-09-01T12:00:00Z';
  state.referralData = { codes: { [id]: 'ABC234' }, accountCreatedAt: {}, attempts: {},
    rows: other.map(player => ({ referrerUserId: id, referredUserId: player.id,
      createdAt: '2026-10-24T12:00:00Z', qualifiedAt: '2026-10-24T12:00:00Z' })) };
  const api = createMockApi(state);
  expect((await api.me()).recruiting?.earnedBadges).toEqual(['founder', 'recruiter']);
  expect((await api.me()).displayedBadge).toBe('founder');
  expect((await api.updateProfile({ displayedBadge: 'recruiter' })).displayedBadge).toBe('recruiter');
  expect((await api.getPlayer(id)).displayedBadge).toBe('recruiter');
  state.displayedBadges = { [id]: 'recruiter' };
  expect((await createMockApi(state).me()).displayedBadge).toBe('recruiter');
  state.deletedUserIds.push(other[0]!.id);
  const afterDeletion = createMockApi(state);
  expect((await afterDeletion.me()).recruiting?.qualifiedCount).toBe(1);
  expect((await afterDeletion.me()).displayedBadge).toBe('founder');
  await expect(afterDeletion.updateProfile({ displayedBadge: 'recruiter' })).rejects.toMatchObject({ code: 'validation_failed' });
});

it.each(['leave', 'delete'] as const)('mirrors early versus permanent %s and moderation exclusions', async action => {
  for (const age of [6, 7, 8]) {
    const state = createReviewFixtureState();
    state.now = new Date('2026-10-24T20:00:00Z');
    const id = state.currentUserId, recruit = state.players.find(player => player.id !== id)!;
    state.referralData = { codes: { [id]: 'ABC234' }, accountCreatedAt: {}, attempts: {}, rows: [{
      referrerUserId: id, referredUserId: recruit.id, createdAt: new Date(state.now.getTime() - age * 86_400_000).toISOString(),
      qualifiedAt: new Date(state.now.getTime() - age * 86_400_000).toISOString(),
    }] };
    if (action === 'leave') for (const squad of state.squads) squad.memberIds = squad.memberIds.filter(member => member !== recruit.id);
    else state.deletedUserIds.push(recruit.id);
    expect((await createMockApi(state).me()).recruiting?.qualifiedCount).toBe(age < 7 ? 0 : 1);
    recruit.suspendedAt = state.now.toISOString();
    expect((await createMockApi(state).me()).recruiting?.qualifiedCount).toBe(0);
    recruit.suspendedAt = null;
    state.recruitRewardEarlyExits = [recruit.id];
    expect((await createMockApi(state).me()).recruiting?.qualifiedCount).toBe(0);
  }
});

it('records an actual mock removal early so the reward cannot reappear after the window', async () => {
  const state = createReviewFixtureState();
  state.now = new Date('2026-10-24T20:00:00Z');
  const id = state.currentUserId, recruit = state.players.find(player => player.id !== id)!;
  const squad = state.squads[0]!;
  for (const row of state.squads) row.memberIds = row.memberIds.filter(member => member !== recruit.id);
  squad.createdBy = id; squad.memberIds = [id, recruit.id];
  state.referralData = { codes: { [id]: 'ABC234' }, accountCreatedAt: {}, attempts: {}, rows: [{
    referrerUserId: id, referredUserId: recruit.id, createdAt: state.now.toISOString(), qualifiedAt: state.now.toISOString(),
  }] };
  const api = createMockApi(state);
  expect((await api.me()).recruiting?.qualifiedCount).toBe(1);
  await api.removeSquadMember(squad.id, recruit.id);
  expect((await api.me()).recruiting?.qualifiedCount).toBe(0);
  api.advanceTo(new Date('2026-11-10T20:00:00Z'));
  expect((await api.me()).recruiting?.qualifiedCount).toBe(0);
});

it('marks only the displayed mock deduction seen and keeps repeated reveal idempotent', async () => {
  const now = new Date('2026-10-24T20:00:00Z');
  const state = createReviewFixtureState(now), match = state.matches.find(row => row.slug === 'review-squad-completed')!;
  const kickoff = new Date(now.getTime() - 28 * 3_600_000);
  match.kickoffAt = kickoff.toISOString(); match.status = 'completed'; match.endedAt = new Date(kickoff.getTime() + 90 * 60_000).toISOString();
  delete state.ratingsRevealedAt[match.id];
  const own = match.players.find(row => row.userId === state.currentUserId)!;
  own.checkedInAt = new Date(kickoff.getTime() + 45 * 60_000).toISOString(); own.attendance = 'late';
  own.firstCommittedAt = new Date(kickoff.getTime() - 60_000).toISOString();
  const raters = state.players.filter(player => player.id !== state.currentUserId).slice(0, 3);
  state.ratings = state.ratings.filter(row => row.matchId !== match.id);
  state.ratings.push(...raters.map(player => ({ matchId: match.id, raterId: player.id, rateeId: state.currentUserId, stars: 4, overall: 86 })));
  const api = createMockApi(state);
  await api.revealRatings(match.id);
  const reward = (await api.me()).recruiting!;
  expect(reward.unseenLateness).toBe(true);
  await api.updateProfile({ recruitingSeen: reward.latestDeductionId! });
  expect((await api.me()).recruiting?.unseenLateness).toBe(false);
  await api.revealRatings(match.id);
  expect((await api.me()).recruiting?.latestDeductionId).toBe(reward.latestDeductionId);
  await expect(api.updateProfile({ recruitingSeen: '70000000-0000-4000-8000-000000000099' })).rejects.toMatchObject({ code: 'validation_failed' });
});
