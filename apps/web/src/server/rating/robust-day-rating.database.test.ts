import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from '@campus-ball/db/testing';
import { accounts, events, matchPlayers, matches, profiles, ratingHistory, ratings, squadMembers, squads, users, venues } from '@campus-ball/db';
import { and, eq } from 'drizzle-orm';
import { revealRatings } from './service';
import { loadLatenessAudits, recomputeRevealedLateness } from './lateness';
import { createMatchService } from '../match/service';
import { loadPodiumCardData } from '../match/podium-card';
import { loadResultCardData } from '../match/result-card';
import {
  computePlayerRating, DAY_RATING_AVERAGING, ENGINE_POINTS_PER_STAR, revealedDayScore, settledArrivalRating,
} from '@campus-ball/shared/rating';

/**
 * #328 against migrated PostgreSQL. The rule: clamp each rating to within a star of the median,
 * then average — for reveals from now on. A game revealed before keeps its numbers everywhere,
 * because the reveal's audit records the rule and an audit without one means the plain mean.
 *
 * Ratings are stored as rounded engine scores: 4.5 stars → 93, 1 star → 50.
 */
const GRUDGE = [93, 93, 50] as const;
const PLAIN = (93 + 93 + 50) / 3;
const ROBUST = (93 + 93 + (93 - ENGINE_POINTS_PER_STAR)) / 3;
const dayScore = (engine: number) => 20 + (engine - 50) * 80 / 49;

describe('#328 robust day rating in migrated PostgreSQL', () => {
  let h: TestDatabase;
  beforeEach(async () => { h ??= await createTestDatabase(); await h.reset(); });
  afterAll(async () => h?.close());

  async function world() {
    const now = new Date();
    const people = await h.db.insert(users).values(Array.from({ length: 4 }, (_, i) => ({ id: crypto.randomUUID(), name: 'Player ' + i, email: crypto.randomUUID() + '@example.test' }))).returning();
    await h.db.insert(accounts).values(people.map(user => ({ id: crypto.randomUUID(), userId: user.id, accountId: user.id, providerId: 'google' })));
    await h.db.insert(profiles).values(people.map(user => ({ userId: user.id, displayName: user.name!, visibility: 'public' as const })));
    const [squad] = await h.db.insert(squads).values({ name: 'Median FC', normalizedHandle: crypto.randomUUID(), createdBy: people[1]!.id }).returning();
    await h.db.insert(squadMembers).values(people.map(user => ({ squadId: squad!.id, userId: user.id })));
    const [venue] = await h.db.insert(venues).values({ name: 'Median Field', area: 'Campus', lat: 1, lng: 1 }).returning();
    const ratee = people[0]!;
    /** A completed game the player arrived on time for, rated `scores` by the three others. */
    async function game(hoursAgo: number, scores: readonly number[] = GRUDGE) {
      const kickoff = new Date(now.getTime() - hoursAgo * 60 * 60_000);
      const at = (min: number) => new Date(kickoff.getTime() + min * 60_000);
      const [match] = await h.db.insert(matches).values({ slug: crypto.randomUUID(), squadId: squad!.id, hostId: people[1]!.id, venueId: venue!.id,
        kickoffAt: kickoff, durationMin: 90, minPlayers: 2, status: 'completed', ratingsRevealAt: at(27 * 60) }).returning();
      const [player] = await h.db.insert(matchPlayers).values({ matchId: match!.id, userId: ratee.id, isVerified: true, rsvp: 'in', attendance: 'present',
        checkedInAt: at(0), firstCommittedAt: at(-60), commitmentTracked: true }).returning();
      await h.db.insert(ratings).values(people.slice(1).map((user, index) => ({ matchId: match!.id, raterId: user.id, rateeId: ratee.id, overall: scores[index]! })));
      return { match: match!, player: player!, kickoff, at };
    }
    /**
     * Writes exactly what `revealRatings` wrote before #328: the audit from the plain mean, with no
     * `averaging` field, and the history row and profile from it. `withAudit: false` is a reveal
     * from before lateness audits existed at all (#272).
     */
    async function revealAsBefore(g: Awaited<ReturnType<typeof game>>, withAudit = true) {
      const audit = settledArrivalRating({ rawEngineScore: PLAIN, raterCount: 3, kickoffAt: g.kickoff,
        checkedInAt: g.at(0), attendance: 'present', firstCommittedAt: g.at(-60) });
      expect(audit).not.toHaveProperty('averaging');
      if (withAudit) await h.db.insert(events).values({ kind: 'rating.lateness.applied', matchId: g.match.id, createdAt: now,
        payload: { revision: 1, players: { [ratee.id]: audit } } });
      const after = computePlayerRating([{ score: audit.adjustedEngineScore, raterCount: 3 }]);
      await h.db.insert(ratingHistory).values({ userId: ratee.id, matchId: g.match.id, before: 80, after, matchScore: audit.adjustedEngineScore, raterCount: 3, ratingsStdDev: null });
      await h.db.update(profiles).set({ rating: after }).where(eq(profiles.userId, ratee.id));
      await h.db.update(ratings).set({ revealedAt: now }).where(eq(ratings.matchId, g.match.id));
      await h.db.update(matches).set({ ratingsRevealedAt: now, status: 'settled' }).where(eq(matches.id, g.match.id));
    }
    const historyOf = async (matchId: string) =>
      (await h.db.select().from(ratingHistory).where(and(eq(ratingHistory.matchId, matchId), eq(ratingHistory.userId, ratee.id))))[0]!;
    const ratingOf = async () => (await h.db.select().from(profiles).where(eq(profiles.userId, ratee.id)))[0]!.rating;
    return { now, people, ratee, game, revealAsBefore, historyOf, ratingOf };
  }

  /** Every surface that shows this player's number for this game, read back from the database. */
  async function surfaces(w: Awaited<ReturnType<typeof world>>, g: { match: { id: string; slug: string }; player: { id: string } }) {
    const detail = await createMatchService(h.db).get(g.match.id, w.ratee.id);
    return {
      own: detail.ratingReceived,
      ownDay: revealedDayScore(detail.ratingReceived),
      ranking: detail.dayRanking?.find(row => row.isViewer)?.score,
      recap: detail.recapRatings?.find(row => row.playerId === g.player.id)?.dayRating,
      podium: (await loadPodiumCardData(h.db, g.match.slug, w.now))?.players.find(row => row.id === g.player.id)?.dayRating,
      resultCard: (await loadResultCardData(h.db, g.match.slug, w.now))?.mvp?.dayRating,
    };
  }

  it('a reveal after #328 records the rule and uses the robust score for the day rating, the overall and every surface', async () => {
    const w = await world();
    const g = await w.game(28);
    expect((await revealRatings(h.db, { matchId: g.match.id, now: w.now })).status).toBe('revealed');
    const audit = (await loadLatenessAudits(h.db, g.match.id)).get(w.ratee.id)!;
    expect(audit).toMatchObject({ averaging: DAY_RATING_AVERAGING, penalty: 0 });
    expect(audit.rawEngineScore).toBeCloseTo(ROBUST, 9);
    expect(audit.adjustedDayScore).toBeCloseTo(dayScore(ROBUST), 9);
    expect((await w.historyOf(g.match.id)).matchScore).toBeCloseTo(ROBUST, 9);
    expect(await w.ratingOf()).toBeCloseTo(computePlayerRating([{ score: ROBUST, raterCount: 3 }]), 9);
    const s = await surfaces(w, g);
    expect(s.own).toMatchObject({ status: 'revealed', averageStars: 4.2 });
    expect(s.ownDay).toBeCloseTo(dayScore(ROBUST), 9);
    // The ranking, the podium and the result card use the same number as the player's own card.
    expect(s.ranking).toBeCloseTo(s.ownDay! / 10, 9);
    expect(s.podium).toBeCloseTo(s.ownDay! / 10, 9);
    expect(s.resultCard).toBeCloseTo(s.ownDay! / 10, 9);
    expect(s.recap).toBe(Math.round(s.ownDay!));
    expect(Math.round(s.ownDay!)).toBeGreaterThan(Math.round(dayScore(PLAIN)));
  });

  it.each([
    ['with its lateness audit', true],
    ['from before lateness audits existed', false],
  ] as const)('a game revealed before #328 (%s) keeps its plain-mean numbers, and a later reveal does not rewrite them', async (_label, withAudit) => {
    const w = await world();
    const old = await w.game(80);
    await w.revealAsBefore(old, withAudit);
    const ratingBefore = await w.ratingOf();
    const before = await surfaces(w, old);
    expect(before.own).toMatchObject({ status: 'revealed', averageStars: 3.3 });
    expect(Math.round(before.ownDay!)).toBe(withAudit ? Math.round(dayScore(PLAIN)) : 66);
    for (const value of [before.ranking, before.podium, before.resultCard]) expect(value).toBeCloseTo(before.ownDay! / 10, 1);
    expect(before.recap).toBe(Math.round(before.ownDay!));

    // Tonight's game reveals under the new rule; the old game's stored and shown numbers stand.
    const tonight = await w.game(28);
    await revealRatings(h.db, { matchId: tonight.match.id, now: w.now });
    expect((await w.historyOf(old.match.id)).matchScore).toBeCloseTo(PLAIN, 9);
    expect((await w.historyOf(tonight.match.id)).matchScore).toBeCloseTo(ROBUST, 9);
    expect(await surfaces(w, old)).toEqual(before);
    // The overall moved by tonight's robust score alone, on top of the old game's plain one.
    expect(await w.ratingOf()).toBeCloseTo(computePlayerRating([{ score: PLAIN, raterCount: 3 }, { score: ROBUST, raterCount: 3 }]), 9);
    expect(await w.ratingOf()).not.toBeCloseTo(ratingBefore, 3);
  });

  it('an attendance correction after reveal keeps the rule the reveal recorded', async () => {
    const w = await world();
    const g = await w.game(28);
    await revealRatings(h.db, { matchId: g.match.id, now: w.now });
    await h.db.update(matchPlayers).set({ checkedInAt: g.at(30), attendance: 'late' }).where(eq(matchPlayers.id, g.player.id));
    expect(await recomputeRevealedLateness(h.db, { matchId: g.match.id, actorId: w.people[1]!.id, reason: 'Corrected arrival', now: w.now })).toBe(1);
    const corrected = (await loadLatenessAudits(h.db, g.match.id)).get(w.ratee.id)!;
    expect(corrected.penalty).toBeGreaterThan(0);
    expect(corrected).toMatchObject({ averaging: DAY_RATING_AVERAGING });
    expect(corrected.rawEngineScore).toBeCloseTo(ROBUST, 9);
    expect((await createMatchService(h.db).get(g.match.id, w.ratee.id)).ratingReceived).toMatchObject({ averageStars: 4.2 });
  });
});
