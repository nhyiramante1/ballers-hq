import { createTestDatabase, type TestDatabase } from '@campus-ball/db/testing';
import { events, matches, matchMvpAwards, matchMvpVotes, matchPlayers, profiles, ratingHistory, ratings,
  squadMembers, squads, users, venues } from '@campus-ball/db';
import { RATING_WINDOW_MS } from '@campus-ball/shared';
import { and, eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { backfillRatingWindow } from './window-backfill';
import { runRatingRevealJob } from './reveal-job';
import { createMatchService } from '../match/service';
import { loadResultCardData } from '../match/result-card';
import { scheduleResultCardWarm } from '../match/result-card-warm';
import type { QStashClient } from '../qstash/client';

vi.mock('../match/result-card-warm', () => ({ scheduleResultCardWarm: vi.fn() }));
vi.mock('../push/runtime', () => ({ bestEffortApnsSender: () => null }));

const NOW = new Date('2026-10-20T12:00:00Z');
const HOUR = 3_600_000;

describe('rating-window rollout against PostgreSQL', () => {
  let harness: TestDatabase;
  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    vi.stubEnv('BETTER_AUTH_URL', 'https://ball.example');
    vi.stubEnv('QSTASH_CALLBACK_BASE_URL', 'https://ball.example');
    vi.mocked(scheduleResultCardWarm).mockClear();
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });
  afterAll(async () => { await harness?.close(); });

  async function seed(end = new Date(NOW.getTime() - 20 * HOUR)) {
    const people = await harness.db.insert(users).values(['One', 'Two', 'Three', 'Four'].map(name => ({
      id: crypto.randomUUID(), name, email: `${crypto.randomUUID()}@example.test`, emailVerified: false,
    }))).returning();
    await harness.db.insert(profiles).values(people.map(person => ({ userId: person.id, displayName: person.name })));
    const [squad] = await harness.db.insert(squads).values({ name: 'Window FC',
      normalizedHandle: `window-${crypto.randomUUID()}`, createdBy: people[0]!.id }).returning();
    await harness.db.insert(squadMembers).values(people.map(person => ({ squadId: squad!.id, userId: person.id })));
    const [venue] = await harness.db.insert(venues).values({ name: 'Field', area: 'Campus', lat: 42.9, lng: -85.5 }).returning();
    const kickoff = new Date(end.getTime() - HOUR);
    const [match] = await harness.db.insert(matches).values({ slug: crypto.randomUUID(), squadId: squad!.id,
      hostId: people[0]!.id, venueId: venue!.id, kickoffAt: kickoff, durationMin: 90, endedAt: end,
      lockedAt: kickoff, status: 'completed', minPlayers: 1, ratingsRevealAt: new Date(end.getTime() + 24 * HOUR) }).returning();
    const roster = await harness.db.insert(matchPlayers).values(people.map((person, index) => ({
      matchId: match!.id, squadId: squad!.id, userId: person.id, rsvp: 'in' as const, isVerified: true,
      attendance: index === 3 ? 'late' as const : 'present' as const,
      checkedInAt: new Date(kickoff.getTime() + (index === 3 ? 30 * 60_000 : 0)),
      firstCommittedAt: new Date(kickoff.getTime() - HOUR), commitmentTracked: true,
    }))).returning();
    await harness.db.insert(ratings).values(people.slice(0, 3).map(person => ({
      matchId: match!.id, raterId: person.id, rateeId: people[3]!.id, overall: 99,
    })));
    await harness.db.insert(matchMvpVotes).values(people.slice(0, 3).map(person => ({
      matchId: match!.id, voterId: person.id, candidateMatchPlayerId: roster[3]!.id,
    })));
    await harness.db.insert(events).values({ matchId: match!.id, kind: 'qstash.rating_reveal.scheduled',
      payload: { messageId: 'old-24-hour-job', notBefore: match!.ratingsRevealAt!.toISOString() } });
    return { match: match!, people, roster, squad: squad! };
  }

  function queue() {
    const accepted = new Map<string, string>();
    const publish = vi.fn<QStashClient['publish']>(async args => {
      const id = accepted.get(args.deduplicationId) ?? `job-${accepted.size + 1}`;
      accepted.set(args.deduplicationId, id);
      return id;
    });
    const cancel = vi.fn<QStashClient['cancel']>();
    return { publish, cancel, accepted, client: { publish, cancel } as unknown as QStashClient };
  }
  const stored = async (id: string) => (await harness.db.select().from(matches).where(eq(matches.id, id)))[0]!;
  const matchEvents = (id: string) => harness.db.select().from(events).where(eq(events.matchId, id));

  it('dry-runs overdue and future rows without writing or touching QStash', async () => {
    const overdue = await seed();
    const future = await seed(new Date(NOW.getTime() - HOUR));
    const before = await harness.db.select().from(matches);
    const beforeEvents = await harness.db.select().from(events);
    const q = queue();
    expect(await backfillRatingWindow(harness.db, q.client, false, NOW)).toEqual(expect.arrayContaining([
      { id: overdue.match.id, squad: 'Window FC', end: overdue.match.endedAt!.toISOString(),
        oldAt: overdue.match.ratingsRevealAt!.toISOString(), newAt: new Date(overdue.match.endedAt!.getTime() + RATING_WINDOW_MS).toISOString(), action: 'reveal now',
        destination: 'https://ball.example/api/webhooks/qstash/rating-reveal' },
      { id: future.match.id, squad: 'Window FC', end: future.match.endedAt!.toISOString(),
        oldAt: future.match.ratingsRevealAt!.toISOString(), newAt: new Date(future.match.endedAt!.getTime() + RATING_WINDOW_MS).toISOString(), action: 'reschedule',
        destination: 'https://ball.example/api/webhooks/qstash/rating-reveal' },
    ]));
    expect(await harness.db.select().from(matches)).toEqual(before);
    expect(await harness.db.select().from(events)).toEqual(beforeEvents);
    expect(await harness.db.select().from(ratingHistory)).toEqual([]);
    expect(q.publish).not.toHaveBeenCalled();
    expect(q.cancel).not.toHaveBeenCalled();
  });

  it('queues overdue reveals without settling locally; production delivery settles normally and old jobs become no-ops', async () => {
    const f = await seed();
    const beforeCard = await loadResultCardData(harness.db, f.match.slug);
    expect(beforeCard).not.toBeNull();
    const q = queue();
    expect(await backfillRatingWindow(harness.db, q.client, true, NOW)).toMatchObject([{ outcome: 'reveal queued' }]);
    expect(q.publish).toHaveBeenCalledTimes(1);
    expect(q.publish.mock.calls[0]![0]).toMatchObject({ immediate: true,
      destination: 'https://ball.example/api/webhooks/qstash/rating-reveal', body: JSON.stringify({ matchId: f.match.id }) });
    expect((await stored(f.match.id)).ratingsRevealedAt).toBeNull();
    expect(await harness.db.select().from(ratingHistory)).toEqual([]);
    expect(await harness.db.select().from(matchMvpAwards)).toEqual([]);
    expect(scheduleResultCardWarm).not.toHaveBeenCalled();
    expect((await matchEvents(f.match.id)).some(event => event.kind.startsWith('notification.'))).toBe(false);
    expect(await backfillRatingWindow(harness.db, q.client, true, NOW)).toEqual([]);
    expect(q.publish).toHaveBeenCalledTimes(1);
    expect((await matchEvents(f.match.id)).find(event => event.kind === 'qstash.rating_reveal.scheduled' &&
      event.payload && typeof event.payload === 'object' && 'immediate' in event.payload)?.payload)
      .toMatchObject({ immediate: true, messageId: 'job-1' });
    expect(await runRatingRevealJob(harness.db, f.match.id, NOW)).toMatchObject({ status: 'revealed' });
    expect(await stored(f.match.id)).toMatchObject({ status: 'settled', ratingsRevealedAt: NOW,
      ratingsRevealAt: new Date(f.match.endedAt!.getTime() + RATING_WINDOW_MS) });
    const [history] = await harness.db.select().from(ratingHistory);
    expect(history).toMatchObject({ userId: f.people[3]!.id, raterCount: 3 });
    expect(history!.matchScore).toBeLessThan(99);
    expect(await harness.db.select().from(matchMvpAwards)).toHaveLength(1);
    const kinds = (await matchEvents(f.match.id)).map(event => event.kind);
    expect(kinds).toEqual(expect.arrayContaining(['rating.lateness.applied', 'ratings.revealed', 'notification.ratings_revealed.delivery']));
    expect(scheduleResultCardWarm).toHaveBeenCalledWith(harness.db, f.match.id);
    const afterCard = await loadResultCardData(harness.db, f.match.slug);
    expect(afterCard!.version).not.toBe(beforeCard!.version);
    expect((await createMatchService(harness.db).get(f.match.id, f.people[0]!.id)).ratingsRevealAt)
      .toBe(new Date(f.match.endedAt!.getTime() + RATING_WINDOW_MS).toISOString());
    const beforeEvents = await matchEvents(f.match.id);
    expect(await backfillRatingWindow(harness.db, q.client, true, NOW)).toEqual([]);
    expect(await runRatingRevealJob(harness.db, f.match.id, f.match.ratingsRevealAt!)).toEqual({ status: 'already_revealed', updatedPlayers: 0 });
    expect(await harness.db.select().from(ratingHistory)).toEqual([history]);
    expect(await matchEvents(f.match.id)).toEqual(beforeEvents);
    expect(scheduleResultCardWarm).toHaveBeenCalledTimes(1);
  });

  it('replaces future schedules using the full-time scheduler, keeps the old job harmless and is idempotent', async () => {
    const f = await seed(new Date(NOW.getTime() - HOUR));
    const q = queue();
    expect(await backfillRatingWindow(harness.db, q.client, true, NOW)).toMatchObject([{ outcome: 'rescheduled' }]);
    const target = new Date(f.match.endedAt!.getTime() + RATING_WINDOW_MS);
    expect(q.publish.mock.calls.map(([args]) => args.notBefore)).toEqual([target, new Date(target.getTime() - 4 * HOUR), new Date(f.match.endedAt!.getTime() + 20 * 60_000 + 3 * HOUR)]);
    expect(q.publish.mock.calls[0]![0]).toMatchObject({ body: JSON.stringify({ matchId: f.match.id }),
      destination: 'https://ball.example/api/webhooks/qstash/rating-reveal' });
    expect(q.cancel).not.toHaveBeenCalled();
    expect((await stored(f.match.id)).ratingsRevealedAt).toBeNull();
    const beforeEvents = await matchEvents(f.match.id);
    expect(await backfillRatingWindow(harness.db, q.client, true, NOW)).toEqual([]);
    expect(q.publish).toHaveBeenCalledTimes(3);
    expect(await matchEvents(f.match.id)).toEqual(beforeEvents);
    expect(await runRatingRevealJob(harness.db, f.match.id, target)).toMatchObject({ status: 'revealed' });
    const afterReveal = await matchEvents(f.match.id);
    expect(await runRatingRevealJob(harness.db, f.match.id, f.match.ratingsRevealAt!)).toMatchObject({ status: 'already_revealed' });
    expect(await matchEvents(f.match.id)).toEqual(afterReveal);
  });

  it('uses scheduled end when not ended yet, including a live match spanning deployment', async () => {
    const f = await seed(new Date(NOW.getTime() + HOUR));
    await harness.db.update(matches).set({ endedAt: null, status: 'live' }).where(eq(matches.id, f.match.id));
    const scheduledEnd = new Date(f.match.kickoffAt.getTime() + f.match.durationMin * 60_000);
    const q = queue();
    const report = await backfillRatingWindow(harness.db, q.client, true, NOW);
    expect(report[0]).toMatchObject({ end: scheduledEnd.toISOString(), newAt: new Date(scheduledEnd.getTime() + RATING_WINDOW_MS).toISOString() });
    expect((await stored(f.match.id)).endedAt).toBeNull();
    expect((await stored(f.match.id)).status).toBe('live');
  });

  it('leaves revealed, cancelled, not-played and no-schedule matches untouched', async () => {
    const revealed = await seed();
    const cancelled = await seed();
    const notPlayed = await seed();
    const legacy = await seed();
    await harness.db.update(matches).set({ ratingsRevealedAt: NOW }).where(eq(matches.id, revealed.match.id));
    await harness.db.update(matches).set({ status: 'cancelled', cancelledAt: NOW }).where(eq(matches.id, cancelled.match.id));
    await harness.db.update(matches).set({ cancelledAt: NOW }).where(eq(matches.id, notPlayed.match.id));
    await harness.db.insert(events).values({ matchId: notPlayed.match.id, kind: 'match.not_played', createdAt: NOW });
    await harness.db.update(matches).set({ ratingsRevealAt: null }).where(eq(matches.id, legacy.match.id));
    const before = await harness.db.select().from(matches);
    const beforeEvents = await harness.db.select().from(events);
    expect(await backfillRatingWindow(harness.db, queue().client, true, NOW)).toEqual([]);
    expect(await harness.db.select().from(matches)).toEqual(before);
    expect(await harness.db.select().from(events)).toEqual(beforeEvents);
  });

  it.each([1, 20])('resumes an interrupted schedule %s hours after end without losing or duplicating jobs', async hours => {
    const f = await seed(new Date(NOW.getTime() - hours * HOUR));
    const q = queue();
    const accept = q.publish.getMockImplementation()!;
    q.publish.mockImplementationOnce(async args => {
      await accept(args);
      throw new Error('network interrupted');
    });
    await expect(backfillRatingWindow(harness.db, q.client, true, NOW)).rejects.toThrow('network interrupted');
    const target = new Date(f.match.endedAt!.getTime() + RATING_WINDOW_MS);
    expect((await stored(f.match.id)).ratingsRevealAt).toEqual(target);
    expect(await backfillRatingWindow(harness.db, null, false, NOW)).toHaveLength(1);
    expect(await backfillRatingWindow(harness.db, q.client, true, NOW)).toMatchObject([{ outcome: hours === 20 ? 'reveal queued' : 'rescheduled' }]);
    expect(q.publish.mock.calls[0]![0].deduplicationId).toBe(q.publish.mock.calls[1]![0].deduplicationId);
    expect(q.accepted.size).toBe(hours === 20 ? 1 : 3);
    expect((await matchEvents(f.match.id)).filter(event => event.kind === 'rating.window.changed')).toHaveLength(1);
    expect(await backfillRatingWindow(harness.db, q.client, true, NOW)).toEqual([]);
  });

  it('fails before any deadline writes when future matches require missing QStash configuration', async () => {
    const f = await seed(new Date(NOW.getTime() - HOUR));
    const overdue = await seed();
    await expect(backfillRatingWindow(harness.db, null, true, NOW)).rejects.toThrow('QStash must be configured');
    expect(await stored(f.match.id)).toEqual(f.match);
    expect(await stored(overdue.match.id)).toEqual(overdue.match);
    expect(await harness.db.select().from(events).where(and(eq(events.matchId, f.match.id), eq(events.kind, 'rating.window.changed')))).toEqual([]);
  });

  it.each(['http://localhost:3000', 'https://localhost', 'https://127.0.0.1', 'https://ball.local'])
    ('refuses applying to %s before writes or publishes', async base => {
      const f = await seed();
      const beforeEvents = await matchEvents(f.match.id);
      const q = queue();
      vi.stubEnv('QSTASH_CALLBACK_BASE_URL', base);
      await expect(backfillRatingWindow(harness.db, q.client, true, NOW)).rejects.toThrow('HTTPS public DNS origin');
      expect(await stored(f.match.id)).toEqual(f.match);
      expect(await matchEvents(f.match.id)).toEqual(beforeEvents);
      expect(q.publish).not.toHaveBeenCalled();
    });

  it('requires QStash even for overdue-only applies', async () => {
    const f = await seed();
    await expect(backfillRatingWindow(harness.db, null, true, NOW)).rejects.toThrow('QStash must be configured');
    expect(await stored(f.match.id)).toEqual(f.match);
  });
});
