import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@campus-ball/db/testing';
import { accounts, events, matches, profiles, ratingHistory, referrals, squadMembers, squads, users, venues } from '@campus-ball/db';
import { eq, sql } from 'drizzle-orm';
import { loadRecruiting, recordRecruitRewardExit } from './recruiting';
import { createPlayerService } from '../player/service';
import { computePlayerRating } from '@campus-ball/shared/rating';
import { leaveSquad } from '../squad/leave';
import { removeSquadMember } from '../squad/member-management';
import { deleteAccount } from '../account/delete';

describe('recruiting projection with real migrations', () => {
  let h: TestDatabase;
  beforeEach(async () => { h ??= await createTestDatabase(); await h.reset(); vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-10-24T20:00:00Z')); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });
  afterAll(async () => h?.close());
  async function player(founder = false) {
    const id = crypto.randomUUID();
    await h.db.insert(users).values({ id, name: 'Player', email: `${id}@example.test` });
    await h.db.insert(accounts).values({ id: crypto.randomUUID(), userId: id, accountId: id, providerId: 'google' });
    await h.db.insert(profiles).values({ userId: id, displayName: 'Player', createdAt: new Date('2026-08-01Z'),
      ...(founder ? { ogBadgeRevealedAt: new Date('2026-09-01Z') } : {}) });
    return id;
  }
  async function recruit(inviter: string, qualified = true, member = true) {
    const id = await player();
    await h.db.insert(referrals).values({ referrerUserId: inviter, referredUserId: id,
      qualifiedAt: qualified ? new Date('2026-10-24T12:00:00Z') : null });
    if (member && qualified) {
      const [squad] = await h.db.insert(squads).values({ name: 'Active recruit', normalizedHandle: crypto.randomUUID(), createdBy: inviter }).returning();
      await h.db.insert(squadMembers).values({ squadId: squad!.id, userId: id });
    }
    return id;
  }
  async function world(id: string) {
    const [squad] = await h.db.insert(squads).values({ name: 'Recruit FC', normalizedHandle: crypto.randomUUID(), createdBy: id }).returning();
    const [venue] = await h.db.insert(venues).values({ name: 'Field', area: 'Campus', lat: 1, lng: 1 }).returning();
    return async (n: number, score = 60, raw = 90) => {
      const [match] = await h.db.insert(matches).values({ squadId: squad!.id, venueId: venue!.id, hostId: id,
        slug: crypto.randomUUID(), kickoffAt: new Date(Date.UTC(2026, 9, n)), durationMin: 90, minPlayers: 2,
        status: 'settled', ratingsRevealedAt: new Date('2026-10-24T13:00:00Z') }).returning();
      await h.db.insert(ratingHistory).values({ matchId: match!.id, userId: id, matchScore: score, raterCount: 3, before: 80, after: 80 });
      await h.db.insert(events).values({ matchId: match!.id, kind: 'rating.lateness.applied',
        payload: { revision: 1, players: { [id]: { rawEngineScore: raw } } } });
      await h.db.update(profiles).set({ rating: computePlayerRating([{ score, raterCount: 3 }]) }).where(eq(profiles.userId, id));
      return match!.id;
    };
  }
  it('caps real profile ratings, preserves stored day/history/reliability, and computes a roster in two queries', async () => {
    const id = await player(); const game = await world(id); await game(1); await recruit(id);
    const original = await h.db.select().from(ratingHistory);
    const spy = vi.spyOn(h.db, 'select');
    const rewards = await loadRecruiting(h.db, [id, id]);
    expect(spy).toHaveBeenCalledTimes(2); spy.mockRestore();
    expect(rewards.get(id)).toMatchObject({ qualifiedCount: 1, restored: 2, displayedBadge: null });
    const service = createPlayerService(h.db);
    const mine = await service.getMine(id);
    expect(mine.rating).toBe(Math.floor(computePlayerRating([{ score: 60 + 2 * 49 / 80, raterCount: 3 }])));
    expect(mine.recruiting?.code).toMatch(/^[A-Z2-9]{6}$/);
    expect(mine.showRate).toBeNull(); expect(mine.punctualityMinutes).toBeNull();
    expect(await h.db.select().from(ratingHistory)).toEqual(original);
    expect((await h.db.select().from(profiles).where(eq(profiles.userId, id)))[0]?.rating).toBeCloseTo(computePlayerRating([{ score: 60, raterCount: 3 }]));
    expect((await service.list(undefined, id)).find(p => p.id === id)?.rating).toBe(mine.rating);
    expect((await service.get(id, id))).not.toHaveProperty('recruiting');
  });
  it('uses the latest correction for this user, even when newer corrections concern someone else', async () => {
    const id = await player(); const game = await world(id); const matchId = await game(1); await recruit(id);
    for (const [revision, players] of [[2, { [id]: { rawEngineScore: 61 } }], [3, { [crypto.randomUUID()]: { rawEngineScore: 99 } }]] as const) {
      await h.db.insert(events).values({ matchId, kind: 'rating.lateness.corrected', payload: { revision, players } });
    }
    const value = (await loadRecruiting(h.db, [id])).get(id)!;
    expect(value.latenessLost).toBeCloseTo(80 / 49);
    expect(value.restored).toBeCloseTo(80 / 49);
  });
  it('rolls late games out by match end, removes suspended/deleted recruits, and counts each qualification once', async () => {
    const id = await player(); const game = await world(id); await game(1);
    const one = await recruit(id); const two = await recruit(id); await recruit(id, false);
    expect((await loadRecruiting(h.db, [id])).get(id)?.displayedBadge).toBe('recruiter');
    await h.db.update(profiles).set({ suspendedAt: new Date() }).where(eq(profiles.userId, one));
    expect((await loadRecruiting(h.db, [id])).get(id)?.qualifiedCount).toBe(1);
    await h.db.delete(accounts).where(eq(accounts.userId, two));
    expect((await loadRecruiting(h.db, [id])).get(id)?.restored).toBe(0);
    for (let n = 2; n <= 11; n++) await game(n, 85, 85);
    const value = (await loadRecruiting(h.db, [id])).get(id)!;
    expect(value.latenessLost).toBe(0); expect(value.restored).toBe(0);
  });
  it.each([{ raw: 90, restored: 4, banked: 0 }, { raw: 61, restored: 80 / 49, banked: 4 - 80 / 49 }])(
    'revokes credit, bank and badge after recruits leave all squads (raw score $raw)', async ({ raw, restored, banked }) => {
    const id = await player(); const game = await world(id); await game(1, 60, raw);
    const one = await recruit(id, true, false); const two = await recruit(id, true, false);
    const [team] = await h.db.insert(squads).values({ name: 'Recruit membership', normalizedHandle: crypto.randomUUID(), createdBy: id }).returning();
    if (!team) throw new Error('Failed to seed recruit membership squad');
    await h.db.insert(squadMembers).values([{ squadId: team.id, userId: one }, { squadId: team.id, userId: two }]);
    const before = (await loadRecruiting(h.db, [id])).get(id);
    expect(before).toMatchObject({ qualifiedCount: 2, displayedBadge: 'recruiter' });
    expect(before?.restored).toBeCloseTo(restored);
    expect(before?.banked).toBeCloseTo(banked);
    await h.db.delete(squadMembers).where(eq(squadMembers.squadId, team.id));
    await h.db.transaction(async tx => { await recordRecruitRewardExit(tx, one, new Date()); await recordRecruitRewardExit(tx, two, new Date()); });
    // Attribution stays sticky (#362); the reward bank must track current eligibility (#374).
    expect((await loadRecruiting(h.db, [id])).get(id)).toMatchObject({ qualifiedCount: 0, restored: 0, banked: 0, displayedBadge: null });
    expect((await loadRecruiting(h.db, [id], new Date('2026-11-10T20:00:00Z'))).get(id)?.qualifiedCount).toBe(0);
  });
  it.each(['leave', 'delete'] as const)('claws back early %s but retains mature recruits, including at the seven-day boundary', async action => {
    const id = await player(); const game = await world(id); await game(1);
    for (const [ageDays, expected] of [[6, 0], [7, 1], [8, 1]] as const) {
      const recruitId = await recruit(id);
      await h.db.update(referrals).set({ qualifiedAt: new Date(Date.now() - ageDays * 86_400_000) }).where(eq(referrals.referredUserId, recruitId));
      if (action === 'delete') await h.db.delete(accounts).where(eq(accounts.userId, recruitId));
      else await h.db.delete(squadMembers).where(eq(squadMembers.userId, recruitId));
      await h.db.transaction(tx => recordRecruitRewardExit(tx, recruitId, new Date()));
      const reward = (await loadRecruiting(h.db, [id])).get(id)!;
      expect(reward.qualifiedCount).toBe(ageDays === 8 ? 2 : expected);
      if (ageDays === 6) expect((await loadRecruiting(h.db, [id], new Date('2026-11-10T20:00:00Z'))).get(id)?.qualifiedCount).toBe(0);
    }
    expect((await loadRecruiting(h.db, [id])).get(id)).toMatchObject({ qualifiedCount: 2, restored: 4, displayedBadge: 'recruiter' });
    const recruits = await h.db.select().from(referrals).where(eq(referrals.referrerUserId, id));
    for (const recruit of recruits) await h.db.update(profiles).set({ suspendedAt: new Date() }).where(eq(profiles.userId, recruit.referredUserId));
    expect((await loadRecruiting(h.db, [id])).get(id)).toMatchObject({ qualifiedCount: 0, restored: 0, banked: 0, displayedBadge: null });
  });
  it.each(['leave', 'remove', 'delete'] as const)('records %s transactionally inside seven days, but not after maturity', async action => {
    for (const age of [6, 8]) {
      const id = await player(); const game = await world(id); await game(1);
      const recruitId = await recruit(id);
      await h.db.update(referrals).set({ qualifiedAt: new Date(Date.now() - age * 86_400_000) }).where(eq(referrals.referredUserId, recruitId));
      const [membership] = await h.db.select().from(squadMembers).where(eq(squadMembers.userId, recruitId));
      await h.db.insert(squadMembers).values({ squadId: membership!.squadId, userId: id });
      expect((await loadRecruiting(h.db, [id])).get(id)).toMatchObject({ qualifiedCount: 1, restored: 2 });
      if (action === 'leave') await leaveSquad(h.db, { squadId: membership!.squadId, userId: recruitId, now: new Date() });
      else if (action === 'remove') await removeSquadMember(h.db, { squadId: membership!.squadId, userId: recruitId, actorId: id, now: new Date() });
      else await deleteAccount(h.db, { userId: recruitId, now: new Date() });
      const expected = age < 7 ? 0 : 1;
      expect((await loadRecruiting(h.db, [id])).get(id)?.qualifiedCount).toBe(expected);
      expect((await loadRecruiting(h.db, [id], new Date('2026-11-10T20:00:00Z'))).get(id)?.qualifiedCount).toBe(expected);
      const exits = await h.db.select().from(events).where(eq(events.userId, recruitId));
      expect(exits.filter(event => event.kind === 'referral.reward.early_exit')).toHaveLength(age < 7 ? 1 : 0);
    }
  });
  it('retains eligibility in any remaining squad, then falls back from a departed Recruiter choice', async () => {
    vi.stubEnv('FOUNDING_MEMBER_CUTOFF', '2026-10-01T00:00:00Z');
    const id = await player(true); const one = await recruit(id); await recruit(id);
    const [extra] = await h.db.insert(squads).values({ name: 'Other squad', normalizedHandle: crypto.randomUUID(), createdBy: id }).returning();
    await h.db.insert(squadMembers).values({ squadId: extra!.id, userId: one });
    const service = createPlayerService(h.db);
    await service.update(id, { displayedBadge: 'recruiter' });
    await h.db.delete(squadMembers).where(eq(squadMembers.squadId, extra!.id));
    expect((await service.getMine(id)).displayedBadge).toBe('recruiter');
    await h.db.delete(squadMembers).where(eq(squadMembers.userId, one));
    expect((await service.getMine(id)).displayedBadge).toBe('founder');
  });
  it('preserves OG, persists an earned choice, refuses forged choices, and falls back when no longer earned', async () => {
    vi.stubEnv('FOUNDING_MEMBER_CUTOFF', '2026-10-01T00:00:00Z');
    const id = await player(true); const first = await recruit(id); await recruit(id);
    const service = createPlayerService(h.db);
    expect((await service.getMine(id)).displayedBadge).toBe('founder');
    expect((await service.update(id, { displayedBadge: 'recruiter' })).displayedBadge).toBe('recruiter');
    expect((await createPlayerService(h.db).getMine(id)).displayedBadge).toBe('recruiter');
    await h.db.update(profiles).set({ suspendedAt: new Date() }).where(eq(profiles.userId, first));
    expect((await service.getMine(id)).displayedBadge).toBe('founder');
    await expect(service.update(id, { displayedBadge: 'recruiter' })).rejects.toMatchObject({ code: 'validation_failed' });
    const stranger = await player();
    await expect(service.update(stranger, { displayedBadge: 'founder' })).rejects.toMatchObject({ code: 'validation_failed' });
    expect(await h.db.select().from(events).where(eq(events.kind, 'profile.badge.selected'))).toHaveLength(1);
  });
  it('does no query for an empty roster and safely returns no rewards before 0044', async () => {
    expect(await loadRecruiting(h.db, [])).toEqual(new Map());
    const id = await player();
    await h.db.execute(sql`alter table referrals rename to referrals_not_applied`);
    try { expect(await loadRecruiting(h.db, [id])).toEqual(new Map()); await recordRecruitRewardExit(h.db, id, new Date()); }
    finally { await h.db.execute(sql`alter table referrals_not_applied rename to referrals`); }
  });
});
