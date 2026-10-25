import { createTestDatabase, type TestDatabase } from '@campus-ball/db/testing';
import { accounts, events, lineupPreferences, matchMvpAwards, matchMvpVotes, matchPlayers, matchRoles, matches, profiles, ratings,
  ratingHistory, squadMembers, squads, userBlocks, users, venues } from '@campus-ball/db';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const auth = vi.hoisted(() => vi.fn());
vi.mock('../http', async original => ({ ...await original<typeof import('../http')>(), requireUserId: auth }));
import { matchReadGeneration, matchReadResponse, matchClockMetadata, clockExpiry, matchingReadTag } from './read-validator';
import { createMatchService } from './service';
import { createPlayerService } from '../player/service';

const NOW = new Date('2026-10-21T12:00:00Z');
describe('match validators against PostgreSQL', () => {
  let harness: TestDatabase;
  beforeEach(async () => {
    harness ??= await createTestDatabase(); await harness.reset();
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(NOW);
  });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });
  afterAll(async () => { await harness?.close(); });

  async function seed() {
    const people = await harness.db.insert(users).values(['Caller', 'Member'].map(name => ({ id: crypto.randomUUID(),
      name, email: `${crypto.randomUUID()}@example.test`, emailVerified: false }))).returning();
    await harness.db.insert(profiles).values(people.map(person => ({ userId: person.id, displayName: person.name })));
    await harness.db.insert(accounts).values(people.map(person => ({ id: crypto.randomUUID(),
      userId: person.id, accountId: person.id, providerId: 'google' })));
    const [squad] = await harness.db.insert(squads).values({ name: 'Validator FC', createdBy: people[0]!.id,
      normalizedHandle: `etag-${crypto.randomUUID()}` }).returning();
    await harness.db.insert(squadMembers).values(people.map(person => ({ userId: person.id, squadId: squad!.id })));
    const [venue] = await harness.db.insert(venues).values({ name: 'Field', area: 'Campus', lat: 42.9, lng: -85.5 }).returning();
    const kickoffAt = new Date(NOW.getTime() + 60 * 60_000);
    const [match] = await harness.db.insert(matches).values({ slug: crypto.randomUUID(), squadId: squad!.id,
      hostId: people[0]!.id, venueId: venue!.id, kickoffAt, durationMin: 180, minPlayers: 1, status: 'locked',
      lockedAt: new Date(NOW.getTime() - 60 * 60_000), createdAt: new Date(NOW.getTime() - 24 * 60 * 60_000),
      updatedAt: new Date(NOW.getTime() - 24 * 60 * 60_000),
      ratingsRevealAt: new Date(kickoffAt.getTime() + 27 * 60 * 60_000) }).returning();
    const roster = await harness.db.insert(matchPlayers).values(people.map(person => ({ matchId: match!.id,
      squadId: squad!.id, userId: person.id, rsvp: 'in' as const, isVerified: true }))).returning();
    auth.mockResolvedValue(people[0]!.id);
    return { people, squad: squad!, venue: venue!, match: match!, roster };
  }

  it('does not advance on reads and observes committed writes, including deletes without updatedAt', async () => {
    const fixture = await seed();
    const before = await matchReadGeneration(harness.db);
    await harness.db.select().from(matches);
    expect(await matchReadGeneration(harness.db)).toBe(before);
    await harness.db.delete(matchPlayers).where(eq(matchPlayers.id, fixture.roster[1]!.id));
    expect(await matchReadGeneration(harness.db)).not.toBe(before);
  });

  it('skips the actual detail/list loaders on unchanged requests and isolates viewers', async () => {
    const fixture = await seed();
    const service = createMatchService(harness.db);
    // /me intentionally allocates a missing invite code once. Settle that real
    // profile write before measuring requests whose database state is unchanged.
    await createPlayerService(harness.db).getMine(fixture.people[0]!.id, true, true);
    for (const list of [false, true]) {
      const url = list ? 'https://ball.example/api/matches' : `https://ball.example/api/matches/${fixture.match.id}`;
      const build = vi.fn((userId: string) => list ? service.list(userId, true, true, true) : service.get(fixture.match.id, userId, undefined, true, true));
      const full = await matchReadResponse(new Request(url), build, harness.db);
      expect(full.status).toBe(200); expect(full.headers.get('ETag')).toBeTruthy();
      const generation = await matchReadGeneration(harness.db);
      await createPlayerService(harness.db).getMine(fixture.people[0]!.id, true, true);
      expect(await matchReadGeneration(harness.db)).toBe(generation);
      build.mockClear();
      const unchanged = await matchReadResponse(new Request(url, { headers: { 'If-None-Match': full.headers.get('ETag')! } }), build, harness.db);
      expect(unchanged.status).toBe(304); expect(await unchanged.text()).toBe(''); expect(build).not.toHaveBeenCalled();
      auth.mockResolvedValueOnce(fixture.people[1]!.id);
      expect((await matchReadResponse(new Request(url, { headers: { 'If-None-Match': full.headers.get('ETag')! } }), build, harness.db)).status).toBe(200);
      expect(build).toHaveBeenCalledTimes(1);
    }
  });

  it('invalidates once for a real invite-code bootstrap and then retains 304s across stable /me reads', async () => {
    const fixture = await seed();
    const service = createMatchService(harness.db);
    const url = `https://ball.example/api/matches/${fixture.match.id}`;
    const build = vi.fn((userId: string) => service.get(fixture.match.id, userId, undefined, true, true));
    const before = await matchReadGeneration(harness.db);
    const initial = await matchReadResponse(new Request(url), build, harness.db);
    expect(await matchReadGeneration(harness.db)).toBe(before);
    const mine = await createPlayerService(harness.db).getMine(fixture.people[0]!.id, true, true);
    expect(mine.recruiting?.code).toMatch(/^[A-Z2-9]{6}$/);
    const bootstrapped = await matchReadGeneration(harness.db);
    expect(bootstrapped).not.toBe(before);
    const refreshed = await matchReadResponse(new Request(url, { headers: { 'If-None-Match': initial.headers.get('ETag')! } }), build, harness.db);
    expect(refreshed.status).toBe(200);
    expect(await matchReadGeneration(harness.db)).toBe(bootstrapped);
    build.mockClear();
    await createPlayerService(harness.db).getMine(fixture.people[0]!.id, true, true);
    expect(await matchReadGeneration(harness.db)).toBe(bootstrapped);
    const unchanged = await matchReadResponse(new Request(url, { headers: { 'If-None-Match': refreshed.headers.get('ETag')! } }), build, harness.db);
    expect(unchanged.status).toBe(304);
    expect(build).not.toHaveBeenCalled();
  });

  it.each(['rsvp', 'check-in', 'lineup', 'result', 'rating', 'reveal', 'venue', 'role', 'guest',
    'profile', 'membership', 'event', 'preferences', 'MVP vote', 'MVP award', 'rating history', 'block',
    'account deletion', 'squad suspension'] as const)('invalidates on %s without depending on payload construction', async kind => {
    const fixture = await seed();
    const before = await matchReadGeneration(harness.db);
    switch (kind) {
      case 'rsvp': await harness.db.update(matchPlayers).set({ rsvp: 'out' }).where(eq(matchPlayers.id, fixture.roster[0]!.id)); break;
      case 'check-in': await harness.db.update(matchPlayers).set({ checkedInAt: NOW }).where(eq(matchPlayers.id, fixture.roster[0]!.id)); break;
      case 'lineup': await harness.db.update(matches).set({ lineupRevision: 1 }).where(eq(matches.id, fixture.match.id)); break;
      case 'result': await harness.db.update(matches).set({ resultRevision: 1, resultHomeScore: 1, resultAwayScore: 0,
        resultOutcome: 'home_win', resultReportedAt: NOW, resultReportedBy: fixture.people[0]!.id,
        resultChallengeClosesAt: new Date(NOW.getTime() + 24 * 60 * 60_000) }).where(eq(matches.id, fixture.match.id)); break;
      case 'rating': await harness.db.insert(ratings).values({ matchId: fixture.match.id, raterId: fixture.people[0]!.id, rateeId: fixture.people[1]!.id, overall: 80 }); break;
      case 'reveal': await harness.db.update(matches).set({ ratingsRevealedAt: NOW }).where(eq(matches.id, fixture.match.id)); break;
      case 'venue': await harness.db.update(venues).set({ name: 'New field name' }).where(eq(venues.id, fixture.venue.id)); break;
      case 'role': await harness.db.insert(matchRoles).values({ matchId: fixture.match.id, kind: 'ball', claimedBy: fixture.people[0]!.id }); break;
      case 'guest': await harness.db.insert(matchPlayers).values({ matchId: fixture.match.id, guestName: 'Guest', rsvp: 'in' }); break;
      case 'profile': await harness.db.update(profiles).set({ nickname: 'New nickname' }).where(eq(profiles.userId, fixture.people[1]!.id)); break;
      case 'membership': await harness.db.delete(squadMembers).where(eq(squadMembers.userId, fixture.people[1]!.id)); break;
      case 'event': await harness.db.insert(events).values({ matchId: fixture.match.id, kind: 'attendance.vouch_undone' }); break;
      case 'preferences': await harness.db.insert(lineupPreferences).values({ userId: fixture.people[0]!.id,
        matchId: fixture.match.id, squadId: fixture.squad.id, mode: 'ours' }); break;
      case 'MVP vote': await harness.db.insert(matchMvpVotes).values({ matchId: fixture.match.id,
        voterId: fixture.people[0]!.id, candidateMatchPlayerId: fixture.roster[1]!.id }); break;
      case 'MVP award': await harness.db.insert(matchMvpAwards).values({ matchId: fixture.match.id,
        candidateMatchPlayerId: fixture.roster[1]!.id, voteCount: 3, awardedAt: NOW }); break;
      case 'rating history': await harness.db.insert(ratingHistory).values({ matchId: fixture.match.id,
        userId: fixture.people[0]!.id, before: 80, after: 81, matchScore: 90, raterCount: 3 }); break;
      case 'block': await harness.db.insert(userBlocks).values({ blockerId: fixture.people[0]!.id, blockedUserId: fixture.people[1]!.id }); break;
      case 'account deletion': await harness.db.delete(accounts).where(eq(accounts.userId, fixture.people[1]!.id)); break;
      case 'squad suspension': await harness.db.update(squads).set({ suspendedAt: NOW }).where(eq(squads.id, fixture.squad.id)); break;
    }
    expect(await matchReadGeneration(harness.db)).not.toBe(before);
  });

  it.each(['kickoff', 'full time', 'reveal'] as const)('expires at %s without any database write', async boundary => {
    const fixture = await seed();
    const at = new Date(NOW.getTime() + 60_000);
    await harness.db.update(matches).set(boundary === 'kickoff' ? { kickoffAt: at }
      : boundary === 'full time' ? { kickoffAt: new Date(at.getTime() - 180 * 60_000) }
      : { ratingsRevealAt: at }).where(eq(matches.id, fixture.match.id));
    const payload = { id: fixture.match.id };
    const expiry = clockExpiry(payload, await matchClockMetadata(harness.db, payload, NOW), NOW.getTime());
    expect(expiry).toBe(at.getTime());
    const generation = await matchReadGeneration(harness.db);
    const full = await matchReadResponse(new Request(`https://ball.example/api/matches/${fixture.match.id}`), async () => payload, harness.db);
    const conditional = new Request(`https://ball.example/api/matches/${fixture.match.id}`, { headers: { 'If-None-Match': full.headers.get('ETag')! } });
    expect(matchingReadTag(conditional, fixture.people[0]!.id, generation, at.getTime() - 1)).toBeTruthy();
    expect(matchingReadTag(conditional, fixture.people[0]!.id, generation, at.getTime())).toBeUndefined();
    expect(await matchReadGeneration(harness.db)).toBe(generation);
  });

  it('expires when a participant historical match ends, even when that match is absent from the list', async () => {
    const fixture = await seed();
    const end = new Date(NOW.getTime() + 60_000);
    const [other] = await harness.db.insert(matches).values({ slug: crypto.randomUUID(), squadId: fixture.squad.id,
      hostId: fixture.people[1]!.id, venueId: fixture.venue.id, kickoffAt: new Date(end.getTime() - 60 * 60_000), durationMin: 60,
      minPlayers: 1, status: 'live' }).returning();
    await harness.db.insert(matchPlayers).values({ matchId: other!.id, userId: fixture.people[1]!.id, rsvp: 'in', attendance: 'present' });
    const payload = [{ id: fixture.match.id }];
    expect(clockExpiry(payload, await matchClockMetadata(harness.db, payload, NOW), NOW.getTime())).toBe(end.getTime());
  });

  it.each(['challenge', 'unreported'] as const)('expires for another squad match at its %s boundary', async kind => {
    const fixture = await seed();
    const at = new Date(NOW.getTime() + 60_000);
    await harness.db.insert(matches).values({ slug: crypto.randomUUID(), squadId: fixture.squad.id,
      hostId: fixture.people[1]!.id, venueId: fixture.venue.id, minPlayers: 1, durationMin: 60, status: 'completed',
      kickoffAt: new Date(at.getTime() - 73 * 60 * 60_000),
      ...(kind === 'challenge' ? { resultRevision: 1, resultOutcome: 'home_win' as const, resultHomeScore: 1,
        resultAwayScore: 0, resultReportedAt: new Date(NOW.getTime() - 60 * 60_000), resultReportedBy: fixture.people[1]!.id,
        resultChallengeClosesAt: at } : {}) });
    const payload = { id: fixture.match.id };
    expect(clockExpiry(payload, await matchClockMetadata(harness.db, payload, NOW), NOW.getTime())).toBe(at.getTime());
  });

  it.each(['detail', 'list'] as const)('reports local %s full-response versus 304 CPU without timing assertions', async scope => {
    const fixture = await seed();
    const service = createMatchService(harness.db);
    const url = scope === 'list' ? 'https://ball.example/api/matches' : `https://ball.example/api/matches/${fixture.match.id}`;
    const build = vi.fn((userId: string) => scope === 'list' ? service.list(userId, true, true, true)
      : service.get(fixture.match.id, userId, undefined, true, true));
    const warm = await matchReadResponse(new Request(url), build, harness.db);
    const conditional = new Request(url, { headers: { 'If-None-Match': warm.headers.get('ETag')! } });
    const samples = 20;
    const cachedSamples = 200;
    let started = process.cpuUsage(); let wall = performance.now();
    for (let index = 0; index < samples; index++) expect((await matchReadResponse(new Request(url), build, harness.db)).status).toBe(200);
    const fullCpu = process.cpuUsage(started); const fullWall = performance.now() - wall;
    build.mockClear(); started = process.cpuUsage(); wall = performance.now();
    for (let index = 0; index < cachedSamples; index++) expect((await matchReadResponse(conditional, build, harness.db)).status).toBe(304);
    const cachedCpu = process.cpuUsage(started);
    process.stdout.write('MATCH_ETAG_BENCHMARK ' + JSON.stringify({ scope, samples, cachedSamples,
      fullCpuMs: (fullCpu.user + fullCpu.system) / samples / 1000, cachedCpuMs: (cachedCpu.user + cachedCpu.system) / cachedSamples / 1000,
      fullWallMs: fullWall / samples, cachedWallMs: (performance.now() - wall) / cachedSamples }) + '\n');
    expect(build).not.toHaveBeenCalled();
  });
});
