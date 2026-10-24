import { createTestDatabase, type TestDatabase } from '@campus-ball/db/testing';
import { accounts, profiles, referrals, referralProfiles, squadMembers, squads, users } from '@campus-ball/db';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createReferralService } from './service';
import { createPlayerService } from '../player/service';

describe('referral attribution against migrated PostgreSQL', () => {
  let harness: TestDatabase;
  beforeEach(async () => { harness ??= await createTestDatabase(); await harness.reset(); });
  afterAll(async () => { await harness?.close(); });
  async function player(ageDays = 0) {
    const id = crypto.randomUUID();
    await harness.db.insert(users).values({ id, name: 'Player', email: `${id}@example.com`, emailVerified: false,
      createdAt: new Date(Date.now() - ageDays * 86400000) });
    await harness.db.insert(profiles).values({ userId: id, displayName: 'Player' });
    await harness.db.insert(accounts).values({ id: crypto.randomUUID(), userId: id, accountId: id, providerId: 'google' });
    return id;
  }
  async function join(userId: string) {
    const id = crypto.randomUUID();
    await harness.db.insert(squads).values({ id, name: 'Squad', normalizedHandle: id, createdBy: userId });
    await harness.db.insert(squadMembers).values({ squadId: id, userId });
    return id;
  }
  it('allocates valid stable unique codes, retrying a real unique-index collision', async () => {
    const one = await player(); const two = await player();
    expect((await createReferralService(harness.db, () => 'ABCDEF').summary(one)).code).toBe('ABCDEF');
    const candidates = ['ABCDEF', 'GHJKMN'];
    const service = createReferralService(harness.db, () => candidates.shift() ?? 'PQRSTU');
    expect((await service.summary(two)).code).toBe('GHJKMN');
    expect((await service.summary(two)).code).toBe('GHJKMN');
    const many = await Promise.all(Array.from({ length: 12 }, () => player()));
    const codes = await Promise.all(many.map(async id => (await createReferralService(harness.db).summary(id)).code));
    expect(new Set(codes).size).toBe(many.length);
    for (const code of codes) expect(code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/);
  });
  it('refuses self-attribution and persists rate limits for invalid guesses', async () => {
    const id = await player(); const service = createReferralService(harness.db);
    const { code } = await service.summary(id);
    await expect(service.apply(id, code ?? '')).rejects.toThrow('own invite code');
    for (let n = 0; n < 4; n++) await expect(service.apply(id, '!bad')).rejects.toMatchObject({ code: 'validation_failed' });
    await expect(service.apply(id, 'ABCDEF')).rejects.toMatchObject({ code: 'rate_limited' });
    await harness.db.update(referralProfiles).set({ referralWindowAt: new Date(Date.now() - 21 * 60000) }).where(eq(referralProfiles.userId, id));
    await expect(service.apply(id, '!bad')).rejects.toMatchObject({ code: 'validation_failed' });
    expect(await harness.db.select().from(referrals)).toHaveLength(0);
  });
  it('qualifies only after a squad join, without verified email; counts once after further joins or leaving', async () => {
    const inviter = await player(); const recruit = await player();
    const service = createReferralService(harness.db);
    const { code } = await service.summary(inviter);
    await service.apply(recruit, ` ${code?.toLowerCase()} `);
    expect((await service.summary(inviter)).qualifiedCount).toBe(0);
    await join(recruit);
    const [first] = await harness.db.select().from(referrals);
    expect(first?.qualifiedAt).toBeInstanceOf(Date);
    expect((await service.summary(inviter)).qualifiedCount).toBe(1);
    await join(recruit);
    await harness.db.delete(squadMembers).where(eq(squadMembers.userId, recruit));
    expect((await service.summary(inviter)).qualifiedCount).toBe(1);
    expect((await harness.db.select().from(referrals))[0]?.qualifiedAt).toEqual(first?.qualifiedAt);
    await expect(service.apply(recruit, code ?? '')).rejects.toThrow('already saved');
    expect(await harness.db.select().from(referrals)).toHaveLength(1);
  });
  it('qualifies immediately if a new account already joined; excludes suspended and tombstoned recruits', async () => {
    const inviter = await player(); const recruit = await player();
    const service = createReferralService(harness.db);
    const { code } = await service.summary(inviter);
    await join(recruit); await service.apply(recruit, code ?? '');
    expect((await service.summary(inviter)).qualifiedCount).toBe(1);
    await harness.db.update(profiles).set({ suspendedAt: new Date() }).where(eq(profiles.userId, recruit));
    expect((await service.summary(inviter)).qualifiedCount).toBe(0);
    await harness.db.update(profiles).set({ suspendedAt: null }).where(eq(profiles.userId, recruit));
    await harness.db.delete(accounts).where(eq(accounts.userId, recruit));
    expect((await service.summary(inviter)).qualifiedCount).toBe(0);
  });
  it('rejects attribution after 7 days and unavailable/deleted/suspended inviters', async () => {
    const inviter = await player(); const old = await player(8); const recruit = await player();
    const service = createReferralService(harness.db);
    const { code } = await service.summary(inviter);
    expect((await service.summary(old)).canApply).toBe(false);
    await expect(service.apply(old, code ?? '')).rejects.toMatchObject({ code: 'forbidden' });
    await harness.db.update(profiles).set({ suspendedAt: new Date() }).where(eq(profiles.userId, inviter));
    await expect(service.apply(recruit, code ?? '')).rejects.toMatchObject({ code: 'validation_failed' });
    await harness.db.update(profiles).set({ suspendedAt: null }).where(eq(profiles.userId, inviter));
    await harness.db.delete(accounts).where(eq(accounts.userId, inviter));
    await expect(service.apply(recruit, code ?? '')).rejects.toMatchObject({ code: 'validation_failed' });
  });
  it('leaves legacy profile reads and new endpoints safe before 0044 is applied', async () => {
    const legacy = await createTestDatabase();
    try {
      for (const statement of [
        'drop trigger squad_referral_qualification on squad_members',
        'drop function qualify_squad_referral()', 'drop function apply_referral(uuid,text)', 'drop function allocate_referral_code(uuid,text)',
        'drop table referrals', 'alter table profiles drop column referral_code, drop column referral_attempts, drop column referral_window_at',
      ]) await legacy.db.execute(sql.raw(statement));
      const id = crypto.randomUUID();
      await legacy.db.insert(users).values({ id, name: 'Legacy', email: `${id}@example.com` });
      await legacy.db.insert(profiles).values({ userId: id, displayName: 'Legacy' });
      expect((await createPlayerService(legacy.db).getMine(id)).displayName).toBe('Legacy');
      expect(await createReferralService(legacy.db).summary(id)).toMatchObject({ available: false });
      expect(await createReferralService(legacy.db).apply(id, 'ABCDEF')).toMatchObject({ available: false });
    } finally { await legacy.close(); }
  });
});
