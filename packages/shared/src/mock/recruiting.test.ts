import { expect, it } from 'vitest';
import { createMockApi } from './index';
import { createReviewFixtureState } from './fixtures';

it('stops supplying reward credit and badges when qualified recruits leave every squad', async () => {
  const state = createReviewFixtureState();
  const id = state.currentUserId;
  const recruits = state.players.filter(player => player.id !== id).slice(0, 2);
  if (recruits.length !== 2) throw new Error('Missing recruit fixtures');
  state.referralData = { codes: { [id]: 'ABC234' }, accountCreatedAt: {}, attempts: {},
    rows: recruits.map(player => ({ referrerUserId: id, referredUserId: player.id,
      createdAt: '2026-10-24T12:00:00Z', qualifiedAt: '2026-10-24T12:00:00Z' })) };
  expect((await createMockApi(state).me()).recruiting?.qualifiedCount).toBe(2);
  const left = new Set(recruits.map(player => player.id));
  for (const squad of state.squads) squad.memberIds = squad.memberIds.filter(member => !left.has(member));
  const after = await createMockApi(state).me();
  expect(after.recruiting?.qualifiedCount).toBe(0);
  expect(after.recruiting?.earnedBadges).not.toContain('recruiter');
});

it('mirrors the two-recruit badge, persisted choice and active-account exclusions in the mock', async () => {
  const state = createReviewFixtureState();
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
  state.deletedUserIds.push(other[0]!.id);
  state.displayedBadges = { [id]: 'recruiter' };
  const afterDeletion = createMockApi(state);
  expect((await afterDeletion.me()).recruiting?.qualifiedCount).toBe(1);
  expect((await afterDeletion.me()).displayedBadge).toBe('founder');
  await expect(afterDeletion.updateProfile({ displayedBadge: 'recruiter' })).rejects.toMatchObject({ code: 'validation_failed' });
});
