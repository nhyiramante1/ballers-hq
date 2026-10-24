import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@campus-ball/db/testing';
import { matchMvpAwards, matchMvpVotes, matchPlayers, matches, profiles, ratings, squadMembers, squads, userBlocks, users, venues } from '@campus-ball/db';
import { eq } from 'drizzle-orm';
import { ratingStarsToEngineScore } from '@campus-ball/shared/rating';
import { loadPodiumCardData } from './podium-card';
import { createMatchService } from './service';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const dbRef = vi.hoisted(() => ({ value: null as unknown as import('@campus-ball/db').Db }));
vi.mock('@campus-ball/db', async original => ({ ...await original<typeof import('@campus-ball/db')>(), getDb: () => dbRef.value }));
import { GET } from '../../app/api/og/match/[slug]/podium/route';

describe('podium reveal, public data and actual image route', () => {
  let harness: TestDatabase;
  beforeEach(async () => { harness ??= await createTestDatabase(); dbRef.value = harness.db; await harness.reset(); });
  afterAll(async () => harness?.close());

  async function seed(revealed = true) {
    const people = await harness.db.insert(users).values(['Marcus Hale', 'Theo Brandt', 'Riley Chen', 'Voter One', 'Voter Two', 'Voter Three'].map(name => ({ id: crypto.randomUUID(), name, email: `${crypto.randomUUID()}@example.com` }))).returning();
    await harness.db.insert(profiles).values(people.map((person, i) => ({ userId: person.id, displayName: person.name!, jerseyNo: [10, 8, 11, 2, 3, 4][i], rating: 73.9 - i })));
    const [squad] = await harness.db.insert(squads).values({ name: 'Jama Black Stars', normalizedHandle: `podium-${crypto.randomUUID()}`, createdBy: people[0]!.id }).returning();
    await harness.db.insert(squadMembers).values(people.map(person => ({ squadId: squad!.id, userId: person.id })));
    const [venue] = await harness.db.insert(venues).values({ name: 'Phi Chi', area: 'Test', lat: 1, lng: 1 }).returning();
    const now = new Date();
    const [match] = await harness.db.insert(matches).values({ slug: `podium-${crypto.randomUUID()}`, squadId: squad!.id, hostId: people[0]!.id, venueId: venue!.id,
      title: 'EZ DUB', opponentName: 'Caucasian Invasion', kickoffAt: new Date(now.getTime() - 26 * 60 * 60_000), durationMin: 60, minPlayers: 2, status: 'settled',
      ratingsRevealAt: new Date(now.getTime() - 60_000), ratingsRevealedAt: revealed ? new Date(now.getTime() - 1000) : null,
      teamAColour: 'black', teamBColour: 'white', resultRevision: 1, resultOutcome: 'home_win', resultHomeScore: 3, resultAwayScore: 1,
      resultReportedAt: new Date(now.getTime() - 25 * 60 * 60_000), resultChallengeClosesAt: new Date(now.getTime() - 60_000),
    }).returning();
    const players = await harness.db.insert(matchPlayers).values(people.map((person, i) => ({ matchId: match!.id, userId: person.id, rsvp: 'in' as const, attendance: 'present' as const, team: i % 2 ? 'b' as const : 'a' as const, lineupPosition: 'mid' as const, lineupOrdinal: Math.floor(i / 2) + 1 }))).returning();
    await harness.db.insert(ratings).values(people.slice(0, 3).flatMap((person, i) => people.slice(3).map(voter => ({ matchId: match!.id, raterId: voter.id, rateeId: person.id, overall: ratingStarsToEngineScore([4.3, 4.1, 3.9][i]!), revealedAt: revealed ? now : null }))));
    return { people, players, match: match!, squad: squad!, now };
  }
  /** #367: a podium place by voting needs three votes, so all three voters choose Marcus. */
  async function award(f: Awaited<ReturnType<typeof seed>>) {
    await harness.db.insert(matchMvpVotes).values(f.people.slice(3).map(person => ({ matchId: f.match.id, voterId: person.id, candidateMatchPlayerId: f.players[0]!.id })));
    await harness.db.insert(matchMvpAwards).values({ matchId: f.match.id, candidateMatchPlayerId: f.players[0]!.id, voteCount: 3, awardedAt: f.now });
  }
  /** Extra players who attended and can vote, on `squadId`'s side. The seed has only three voters. */
  async function addVoters(f: Awaited<ReturnType<typeof seed>>, count: number, squadId: string | null = null) {
    if (count === 0) return [];
    const people = await harness.db.insert(users).values(Array.from({ length: count }, (_, i) => ({ id: crypto.randomUUID(), name: `Extra Voter ${i}`, email: `${crypto.randomUUID()}@example.com` }))).returning();
    await harness.db.insert(profiles).values(people.map(person => ({ userId: person.id, displayName: person.name! })));
    await harness.db.insert(squadMembers).values(people.map(person => ({ squadId: squadId ?? f.squad.id, userId: person.id })));
    await harness.db.insert(matchPlayers).values(people.map(person => ({ matchId: f.match.id, userId: person.id, squadId, rsvp: 'in' as const, attendance: 'present' as const })));
    return people;
  }
  const get = (slug: string, query = '') => GET(new Request(`http://localhost/api/og/match/${slug}/podium${query}`), { params: Promise.resolve({ slug }) });

  it('passes the full nickname through the public DTO and invalidates the image version', async () => {
    const fixture = await seed();
    const before = (await loadPodiumCardData(harness.db, fixture.match.slug))!;
    await harness.db.update(profiles).set({ nickname: 'BIG KOK' }).where(eq(profiles.userId, fixture.people[0]!.id));
    const renamed = (await loadPodiumCardData(harness.db, fixture.match.slug))!;
    expect(renamed.players.find(player => player.id === fixture.players[0]!.id)?.nickname).toBe('BIG KOK');
    expect(renamed.version).not.toBe(before.version);
    await harness.db.update(profiles).set({ visibility: 'private' }).where(eq(profiles.userId, fixture.people[0]!.id));
    expect(JSON.stringify(await loadPodiumCardData(harness.db, fixture.match.slug))).not.toContain('BIG KOK');
  });
  it('returns 404 before actual reveal, including guessed versions and a future reveal marker', async () => {
    const f = await seed(false);
    for (const query of ['', '?v=guessed&theme=light']) {
      const response = await get(f.match.slug, query);
      expect(response.status).toBe(404);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect(await response.text()).not.toContain('Marcus');
    }
    expect((await createMatchService(harness.db).get(f.match.id, f.people[0]!.id)).podiumCardVersion).toBeNull();
    await harness.db.update(matches).set({ ratingsRevealedAt: new Date(Date.now() + 60_000) }).where(eq(matches.id, f.match.id));
    expect((await get(f.match.slug)).status).toBe(404);
    expect((await get('missing-slug')).status).toBe(404);
  });
  it('selects top rated with threshold, correct /10 average, kit colours and current displayed rating', async () => {
    const f = await seed();
    const card = (await loadPodiumCardData(harness.db, f.match.slug))!;
    expect(card.source).toBe('Top rated');
    expect(card.players.map(player => player.dayRating)).toEqual([8.6, 8.2, 7.8]);
    expect(card.players[0]).toMatchObject({ name: 'Marcus Hale', number: 10, colour: 'black', currentRating: 73 });
    expect(card.players[1]?.colour).toBe('white');
    expect(card.score).toEqual({ home: 3, away: 1, pending: false });
    const detail = await createMatchService(harness.db).get(f.match.id, f.people[0]!.id);
    expect(detail.podiumCardVersion).toBe(card.version);
    await harness.db.update(profiles).set({ rating: 80 }).where(eq(profiles.userId, f.people[0]!.id));
    expect((await loadPodiumCardData(harness.db, f.match.slug))?.version).not.toBe(card.version);
    await harness.db.delete(ratings).where(eq(ratings.raterId, f.people[3]!.id));
    expect((await loadPodiumCardData(harness.db, f.match.slug))?.players).toEqual([]);
  });
  it('uses awarded MVP vote ranking at three ballots, not highest rating or unawarded ballots', async () => {
    const f = await seed();
    await award(f);
    // Make Theo the highest rated: Marcus's three votes must still lead.
    await harness.db.update(ratings).set({ overall: ratingStarsToEngineScore(5) }).where(eq(ratings.rateeId, f.people[1]!.id));
    expect(await loadPodiumCardData(harness.db, f.match.slug)).toMatchObject({ source: 'MVP vote', players: [
      { name: 'Marcus Hale', rank: 1, source: 'MVP vote' }, { name: 'Theo Brandt', rank: 2, source: 'Top rated' }, { name: 'Riley Chen', rank: 3, source: 'Top rated' },
    ] });
    // #367: two votes and one, as the old fixture cast them, earn no place by voting; rating decides.
    await harness.db.update(matchMvpVotes).set({ candidateMatchPlayerId: f.players[1]!.id }).where(eq(matchMvpVotes.voterId, f.people[5]!.id));
    expect(await loadPodiumCardData(harness.db, f.match.slug)).toMatchObject({ source: 'Top rated', players: [
      { name: 'Theo Brandt', rank: 1, source: 'Top rated' }, { name: 'Marcus Hale', rank: 2, source: 'Top rated' }, { name: 'Riley Chen', rank: 3, source: 'Top rated' },
    ] });
    await harness.db.delete(matchMvpVotes).where(eq(matchMvpVotes.voterId, f.people[3]!.id));
    expect((await loadPodiumCardData(harness.db, f.match.slug))?.source).toBe('Top rated');
    await harness.db.delete(matchMvpAwards);
    expect((await loadPodiumCardData(harness.db, f.match.slug))?.source).toBe('Top rated');
  });
  it.each([1, 2, 3])('fills real revealed podiums when votes place %s players', async count => {
    const f = await seed();
    // #367: each player placed by voting needs three votes, so 3 × count voters.
    const indices = Array.from({ length: 3 * count }, (_, i) => Math.floor(i / 3));
    const voters = [...f.people.slice(3), ...await addVoters(f, 3 * count - 3)];
    await harness.db.insert(matchMvpVotes).values(indices.map((candidate, i) => ({ matchId: f.match.id, voterId: voters[i]!.id, candidateMatchPlayerId: f.players[candidate]!.id })));
    await harness.db.insert(matchMvpAwards).values((count === 3 ? [0, 1, 2] : [0]).map(i => ({ matchId: f.match.id, candidateMatchPlayerId: f.players[i]!.id, voteCount: indices.filter(index => index === i).length, awardedAt: f.now })));
    const card = (await loadPodiumCardData(harness.db, f.match.slug))!;
    expect(card.version).toMatch(/^pd7-/);
    expect(card.matchId).toBe(f.match.id);
    expect(card.source).toBe('MVP vote');
    expect(card.players).toHaveLength(3);
    expect(new Set(card.players.map(player => player.id)).size).toBe(3);
    expect(card.players.filter(player => player.source === 'MVP vote')).toHaveLength(count);
    expect(card.players.filter(player => player.source === 'Top rated')).toHaveLength(3 - count);
    if (count < 3) expect(card.players[0]?.id).toBe(f.players[0]!.id);
    const fullVersion = card.version;
    if (count === 1) {
      // The exact minimum qualifies; dropping to two leaves no eligible fillers.
      await harness.db.delete(ratings).where(eq(ratings.raterId, f.people[3]!.id));
      const insufficient = (await loadPodiumCardData(harness.db, f.match.slug))!;
      expect(insufficient.players).toHaveLength(1);
      expect(insufficient.players[0]).toMatchObject({ id: f.players[0]!.id, source: 'MVP vote', dayRating: null });
      expect(insufficient.version).not.toBe(fullVersion);
    }
  });
  it('does not combine under-quorum home and away ballots; either chair gets the same public version', async () => {
    const f = await seed();
    const [away] = await harness.db.insert(squads).values({ name: 'Visitors', normalizedHandle: `away-${crypto.randomUUID()}`, createdBy: f.people[3]!.id }).returning();
    await harness.db.insert(squadMembers).values(f.people.slice(3).map(person => ({ squadId: away!.id, userId: person.id })));
    await harness.db.update(matches).set({ awaySquadId: away!.id, awaySquadAcceptedAt: new Date(), opponentName: null }).where(eq(matches.id, f.match.id));
    for (let i = 0; i < f.players.length; i++) await harness.db.update(matchPlayers).set({ squadId: i < 3 ? f.squad.id : away!.id }).where(eq(matchPlayers.id, f.players[i]!.id));
    await harness.db.insert(matchMvpVotes).values([
      { matchId: f.match.id, voterId: f.people[1]!.id, candidateMatchPlayerId: f.players[0]!.id },
      { matchId: f.match.id, voterId: f.people[2]!.id, candidateMatchPlayerId: f.players[0]!.id },
      { matchId: f.match.id, voterId: f.people[4]!.id, candidateMatchPlayerId: f.players[3]!.id },
      { matchId: f.match.id, voterId: f.people[5]!.id, candidateMatchPlayerId: f.players[3]!.id },
    ]);
    // Defensive witness: even a persisted anomalous award cannot bypass its side's quorum.
    await harness.db.insert(matchMvpAwards).values({ matchId: f.match.id, candidateMatchPlayerId: f.players[0]!.id, voteCount: 2, awardedAt: f.now });
    expect((await loadPodiumCardData(harness.db, f.match.slug))?.source).toBe('Top rated');
    await harness.db.insert(matchMvpVotes).values({ matchId: f.match.id, voterId: f.people[0]!.id, candidateMatchPlayerId: f.players[1]!.id });
    // #367: quorum alone no longer places Marcus (two votes); a third home vote does.
    expect((await loadPodiumCardData(harness.db, f.match.slug))?.source).toBe('Top rated');
    const [extra] = await addVoters(f, 1, f.squad.id);
    await harness.db.insert(matchMvpVotes).values({ matchId: f.match.id, voterId: extra!.id, candidateMatchPlayerId: f.players[0]!.id });
    const card = (await loadPodiumCardData(harness.db, f.match.slug))!;
    expect(card.source).toBe('MVP vote');
    expect(card.players.map(player => player.id)).toEqual([f.players[0]!.id, f.players[1]!.id, f.players[2]!.id]);
    const service = createMatchService(harness.db);
    expect((await service.get(f.match.id, f.people[0]!.id)).podiumCardVersion).toBe(card.version);
    expect((await service.get(f.match.id, f.people[3]!.id)).podiumCardVersion).toBe(card.version);
    await harness.db.update(squads).set({ suspendedAt: new Date() }).where(eq(squads.id, away!.id));
    expect((await get(f.match.slug)).status).toBe(404);
  });
  it('supports a voted accountless guest, withholding nonexistent and sub-threshold ratings', async () => {
    const f = await seed();
    await harness.db.delete(ratings).where(eq(ratings.matchId, f.match.id));
    const [guest] = await harness.db.insert(matchPlayers).values({ matchId: f.match.id, guestName: 'Guest Striker', guestJerseyNo: 9, rsvp: 'in', attendance: 'present' }).returning();
    await harness.db.insert(matchMvpVotes).values(f.people.slice(3).map(person => ({ matchId: f.match.id, voterId: person.id, candidateMatchPlayerId: guest!.id })));
    await harness.db.insert(matchMvpAwards).values({ matchId: f.match.id, candidateMatchPlayerId: guest!.id, voteCount: 3, awardedAt: f.now });
    expect((await loadPodiumCardData(harness.db, f.match.slug))?.players).toEqual([
      { id: guest!.id, name: 'Guest Striker', number: 9, colour: 'black', dayRating: null, currentRating: null, rank: 1, source: 'MVP vote' },
    ]);
    await harness.db.update(matchPlayers).set({ isVerified: false }).where(eq(matchPlayers.id, guest!.id));
    expect((await loadPodiumCardData(harness.db, f.match.slug))?.players).toEqual([]);
  });
  it('excludes private, suspended and blocked players; no rater identities or ballot counts in the render DTO', async () => {
    const f = await seed();
    await harness.db.update(profiles).set({ visibility: 'private' }).where(eq(profiles.userId, f.people[0]!.id));
    await harness.db.update(profiles).set({ suspendedAt: new Date() }).where(eq(profiles.userId, f.people[1]!.id));
    await harness.db.insert(userBlocks).values({ blockerId: f.people[2]!.id, blockedUserId: f.people[3]!.id });
    const card = (await loadPodiumCardData(harness.db, f.match.slug))!;
    expect(card.players).toEqual([]);
    expect(JSON.stringify(card)).not.toMatch(/Voter|raterId|raterCount|votes|ballot/);
    await harness.db.update(squads).set({ suspendedAt: new Date() }).where(eq(squads.id, f.squad.id));
    expect((await get(f.match.slug)).status).toBe(404);
  });
  it('renders real 1080x1040 PNGs for both themes, with exact/stale/unversioned CDN policies', async () => {
    const f = await seed();
    await harness.db.insert(matchMvpVotes).values(f.people.slice(3).map(person => ({ matchId: f.match.id, voterId: person.id, candidateMatchPlayerId: f.players[0]!.id })));
    await harness.db.insert(matchMvpAwards).values({ matchId: f.match.id, candidateMatchPlayerId: f.players[0]!.id, voteCount: 3, awardedAt: f.now });
    const card = (await loadPodiumCardData(harness.db, f.match.slug))!;
    expect(card.players.map(player => player.source)).toEqual(['MVP vote', 'Top rated', 'Top rated']);
    for (const theme of ['dark', 'light']) {
      const response = await get(f.match.slug, `?theme=${theme}&v=${card.version}`);
      expect(response.status).toBe(200);
      expect(response.headers.get('Content-Type')).toBe('image/png');
      for (const header of ['Cache-Control', 'CDN-Cache-Control', 'Vercel-CDN-Cache-Control']) expect(response.headers.get(header)).toBe('no-store');
      expect(response.headers.get('X-Result-Card-Version')).toBe(card.version);
      const bytes = Buffer.from(await response.arrayBuffer());
      expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
      expect(bytes.readUInt32BE(16)).toBe(1080);
      expect(bytes.readUInt32BE(20)).toBe(1040);
      if (process.env.PODIUM_EVIDENCE_DIR) {
        await mkdir(process.env.PODIUM_EVIDENCE_DIR, { recursive: true });
        await writeFile(join(process.env.PODIUM_EVIDENCE_DIR, `podium-${theme}.png`), bytes);
      }
    }
    const stale = await get(f.match.slug, `?v=pd2-${card.version.slice(4)}`);
    expect(stale.headers.get('Cache-Control')).toBe('no-store');
    await stale.arrayBuffer();
    const fresh = await get(f.match.slug);
    expect(fresh.headers.get('Cache-Control')).toBe('no-store');
    expect(fresh.headers.get('CDN-Cache-Control')).toBe('no-store');
    await fresh.arrayBuffer();
  }, 45000);
});
