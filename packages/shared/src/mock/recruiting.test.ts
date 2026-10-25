import { expect, it } from 'vitest';
import { createMockApi } from './index';
import { createReviewFixtureState } from './fixtures';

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
