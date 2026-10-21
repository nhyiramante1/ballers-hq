import { createTestDatabase, type TestDatabase } from '@campus-ball/db/testing';
import { events, profiles, users } from '@campus-ball/db';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPlayerService } from './service';

describe('OG profile self-healing from route provenance', () => {
  let h: TestDatabase;
  beforeEach(async () => { h ??= await createTestDatabase(); await h.reset(); vi.stubEnv('FOUNDING_MEMBER_CUTOFF', '2026-10-30T00:00:00Z'); });
  afterEach(() => vi.unstubAllEnvs());
  afterAll(async () => h?.close());
  async function seed(createdAt = new Date('2026-09-01T00:00:00Z')) {
    const [user] = await h.db.insert(users).values({ id: crypto.randomUUID(), name: 'Founder', email: `${crypto.randomUUID()}@example.test`, emailVerified: true }).returning();
    await h.db.insert(profiles).values({ userId: user!.id, displayName: 'Founder', createdAt });
    return user!.id;
  }
  it.each(['attendance.present', 'attendance.late'])('heals a past %s route event exactly once', async kind => {
    const id = await seed(), service = createPlayerService(h.db);
    await h.db.insert(events).values({ userId: id, kind, payload: { distanceM: 8, accuracyM: 5 }, createdAt: new Date('2026-10-01T00:00:00Z') });
    const first = await service.getMine(id);
    expect(first.ogBadgeRevealedAt).toEqual(expect.any(String));
    expect((await service.getMine(id)).ogBadgeRevealedAt).toBe(first.ogBadgeRevealedAt);
    expect((await h.db.select().from(profiles).where(eq(profiles.userId, id)))[0]?.ogBadgeRevealedAt?.toISOString()).toBe(first.ogBadgeRevealedAt);
  });
  it.each([
    ['attendance.vouched', { distanceM: 8, accuracyM: 5 }],
    ['player.host_added', { distanceM: 8, accuracyM: 5 }],
    ['attendance.present', { reporterId: 'controller' }],
    ['attendance.late', { distanceM: '8', accuracyM: 5 }],
  ])('does not heal from %s without route proof', async (kind, payload) => {
    const id = await seed();
    await h.db.insert(events).values({ userId: id, kind: kind as string, payload });
    expect((await createPlayerService(h.db).getMine(id)).ogBadgeRevealedAt).toBeNull();
  });
  it('never heals a non-founder, another account, or a future event', async () => {
    const founder = await seed(), other = await seed(new Date('2026-11-01T00:00:00Z'));
    await h.db.insert(events).values([{ userId: other, kind: 'attendance.present', payload: { distanceM: 8, accuracyM: 5 } },
      { userId: founder, kind: 'attendance.present', payload: { distanceM: 8, accuracyM: 5 }, createdAt: new Date('2099-01-01T00:00:00Z') }]);
    const service = createPlayerService(h.db);
    expect((await service.getMine(founder)).ogBadgeRevealedAt).toBeNull();
    expect((await service.getMine(other)).ogBadgeRevealedAt).toBeNull();
  });
  it('only the private profile read heals; public player details do not', async () => {
    const id = await seed();
    await h.db.insert(events).values({ userId: id, kind: 'attendance.present', payload: { distanceM: 8, accuracyM: null } });
    const service = createPlayerService(h.db);
    expect((await service.get(id, id)).ogBadgeRevealedAt).toBeNull();
    expect((await service.getMine(id)).ogBadgeRevealedAt).not.toBeNull();
  });
});
