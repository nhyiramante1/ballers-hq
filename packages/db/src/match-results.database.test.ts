import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";

import { createTestDatabase, type TestDatabase } from "./testing";
import { matches, squads, users, venues } from "./schema";

describe("CV-187 match-result persistence", () => {
  let harness: TestDatabase;

  beforeAll(async () => { harness = await createTestDatabase(); });
  beforeEach(async () => { await harness.reset(); });
  afterAll(async () => { await harness.close(); });

  async function seedMatch(values: Partial<typeof matches.$inferInsert> = {}) {
    const userId = crypto.randomUUID();
    await harness.db.insert(users).values({ id: userId, name: "Reporter", email: `${userId}@example.com` });
    const [venue] = await harness.db.insert(venues).values({ name: "Result pitch", area: "Test", lat: 1, lng: 1 }).returning();
    const [home, away] = await harness.db.insert(squads).values([
      { name: "Home", normalizedHandle: `home-${userId}`, createdBy: userId },
      { name: "Away", normalizedHandle: `away-${userId}`, createdBy: userId },
    ]).returning();
    const acceptedAt = new Date("2026-09-14T09:00:00.000Z");
    const [match] = await harness.db.insert(matches).values({
      slug: `result-${crypto.randomUUID()}`,
      squadId: home!.id,
      awaySquadId: away!.id,
      awaySquadAcceptedAt: acceptedAt,
      hostId: userId,
      venueId: venue!.id,
      kickoffAt: new Date("2026-09-14T10:00:00.000Z"),
      durationMin: 90,
      minPlayers: 4,
      ...values,
    }).returning();
    return { match: match!, home: home!, away: away!, userId };
  }

  it("keeps every legacy result field null at revision zero", async () => {
    const { match } = await seedMatch({ awaySquadId: null, awaySquadAcceptedAt: null });
    const [row] = await harness.db.select({
      outcome: matches.resultOutcome,
      homeScore: matches.resultHomeScore,
      awayScore: matches.resultAwayScore,
      forfeitedSide: matches.resultForfeitedSide,
      reportedAt: matches.resultReportedAt,
      challengeClosesAt: matches.resultChallengeClosesAt,
      disputedAt: matches.resultDisputedAt,
      revision: matches.resultRevision,
    }).from(matches).where(eq(matches.id, match.id));
    expect(row).toEqual({ outcome: null, homeScore: null, awayScore: null, forfeitedSide: null, reportedAt: null,
      challengeClosesAt: null, disputedAt: null, revision: 0 });
  });

  it("keeps the additive opponent column nullable and preserves real-squad result eligibility", async () => {
    const { match } = await seedMatch();
    expect(match.opponentName).toBeNull();
    const metadata = await harness.db.execute(sql`select data_type, is_nullable, column_default from information_schema.columns where table_schema = 'public' and table_name = 'matches' and column_name = 'opponent_name'`) as unknown as { rows: unknown[] };
    expect(metadata.rows).toEqual([{ data_type: "text", is_nullable: "YES", column_default: null }]);
    await expect(harness.db.update(matches).set({ opponentName: "Northside FC" }).where(eq(matches.id, match.id)))
      .rejects.toMatchObject({ cause: { code: "23514" } });
  });

  it("stores a result against an off-app opponent, but not on a cancelled one (owner, 2026-10-14)", async () => {
    const { match } = await seedMatch({ awaySquadId: null, awaySquadAcceptedAt: null, opponentName: "Northside FC" });
    expect(match.opponentName).toBe("Northside FC");
    expect(match.awaySquadId).toBeNull();
    await harness.db.update(matches).set({
      resultRevision: 1, resultOutcome: "draw",
      resultReportedAt: new Date(), resultChallengeClosesAt: new Date(),
    }).where(eq(matches.id, match.id));
    const [stored] = await harness.db.select().from(matches).where(eq(matches.id, match.id));
    expect(stored).toMatchObject({ opponentName: "Northside FC", resultRevision: 1, resultOutcome: "draw" });
    await expect(harness.db.update(matches).set({ cancelledAt: new Date() }).where(eq(matches.id, match.id)))
      .rejects.toMatchObject({ cause: { code: "23514" } });
  });

  it.each(["x", "x".repeat(61), "   "])("rejects invalid raw opponent storage: %s", async opponentName => {
    const { match } = await seedMatch({ awaySquadId: null, awaySquadAcceptedAt: null });
    await expect(harness.db.update(matches).set({ opponentName }).where(eq(matches.id, match.id)))
      .rejects.toMatchObject({ cause: { code: "23514" } });
  });

  it.each([
    ["outcome only", sql`result_outcome = 'home_win', result_revision = 1`],
    ["reported time only", sql`result_reported_at = now(), result_revision = 1`],
    ["challenge time only", sql`result_challenge_closes_at = now(), result_revision = 1`],
    ["only outcome missing", sql`result_reported_at = now(), result_challenge_closes_at = now(), result_revision = 1`],
    ["only reported time missing", sql`result_outcome = 'draw', result_challenge_closes_at = now(), result_revision = 1`],
    ["only challenge time missing", sql`result_outcome = 'draw', result_reported_at = now(), result_revision = 1`],
    ["dispute without report", sql`result_disputed_at = now()`],
    ["unknown outcome", sql`result_outcome = 'home', result_reported_at = now(), result_challenge_closes_at = now(), result_revision = 1`],
  ])("rejects partial-null core state: %s", async (_label, assignment) => {
    const { match } = await seedMatch();
    await expect(harness.db.execute(sql`update matches set ${assignment} where id = ${match.id}`))
      .rejects.toMatchObject({ cause: { code: "23514" } });
  });

  it.each([
    ["one-sided score", sql`result_home_score = 2`],
    ["contradictory outcome", sql`result_home_score = 1, result_away_score = 2`],
    ["negative score", sql`result_home_score = -1, result_away_score = 0`],
    ["score above 99", sql`result_home_score = 100, result_away_score = 0`],
  ])("rejects %s", async (_label, scoreAssignment) => {
    const { match } = await seedMatch();
    await expect(harness.db.execute(sql`update matches set result_outcome = 'home_win',
      result_reported_at = now(), result_challenge_closes_at = now() + interval '72 hours',
      result_revision = 1, ${scoreAssignment} where id = ${match.id}`))
      .rejects.toMatchObject({ cause: { code: "23514" } });
  });

  it("accepts outcome-only and every valid score ordering including 0 and 99", async () => {
    const outcomeOnly = await seedMatch();
    await expect(harness.db.execute(sql`update matches set result_outcome = 'away_win',
      result_reported_at = now(), result_challenge_closes_at = now() + interval '72 hours',
      result_revision = 1 where id = ${outcomeOnly.match.id}`)).resolves.toBeDefined();

    for (const [homeScore, awayScore, outcome] of [[99, 0, "home_win"], [0, 0, "draw"], [0, 99, "away_win"]] as const) {
      const seeded = await seedMatch();
      await expect(harness.db.update(matches).set({ resultOutcome: outcome, resultHomeScore: homeScore,
        resultAwayScore: awayScore, resultReportedAt: new Date(), resultChallengeClosesAt: new Date(),
        resultRevision: 1 }).where(eq(matches.id, seeded.match.id))).resolves.toBeDefined();
    }
  });

  it.each([
    ['home', 'away_win'], ['away', 'home_win'], ['both', null],
  ] as const)('accepts a %s-side forfeit only with its canonical outcome', async (forfeitedSide, outcome) => {
    const { match } = await seedMatch();
    await expect(harness.db.update(matches).set({ resultForfeitedSide: forfeitedSide,
      resultOutcome: outcome, resultReportedAt: new Date(), resultChallengeClosesAt: new Date(),
      resultRevision: 1 }).where(eq(matches.id, match.id))).resolves.toBeDefined();
  });

  it('rejects a forfeit whose side and winner contradict each other', async () => {
    const { match } = await seedMatch();
    await expect(harness.db.update(matches).set({ resultForfeitedSide: 'home',
      resultOutcome: 'home_win', resultReportedAt: new Date(), resultChallengeClosesAt: new Date(),
      resultRevision: 1 }).where(eq(matches.id, match.id)))
      .rejects.toMatchObject({ cause: { code: '23514' } });
  });

  // A squad-only game (no away squad, not cancelled) can now hold a score (#280, migration 0041).
  it("accepts a result on a squad-only match", async () => {
    const { match } = await seedMatch({ awaySquadId: null, awaySquadAcceptedAt: null });
    await harness.db.update(matches).set({ resultOutcome: "home_win", resultHomeScore: 3, resultAwayScore: 1,
      resultReportedAt: new Date(), resultChallengeClosesAt: new Date(), resultRevision: 1 }).where(eq(matches.id, match.id));
    const [row] = await harness.db.select().from(matches).where(eq(matches.id, match.id));
    expect(row?.resultRevision).toBe(1);
  });

  it.each([
    ["cancelled squad-only", { awaySquadId: null, awaySquadAcceptedAt: null, cancelledAt: new Date("2026-09-14T09:30:00Z") }],
    ["pending", { awaySquadAcceptedAt: null }],
    ["declined", { awaySquadAcceptedAt: null, awaySquadDeclinedAt: new Date("2026-09-14T09:00:00Z") }],
    ["cancelled", { cancelledAt: new Date("2026-09-14T09:30:00Z") }],
  ] as const)("rejects a result on a %s match", async (_label, values) => {
    const { match } = await seedMatch(values);
    await expect(harness.db.update(matches).set({ resultOutcome: "draw", resultReportedAt: new Date(),
      resultChallengeClosesAt: new Date(), resultRevision: 1 }).where(eq(matches.id, match.id)))
      .rejects.toMatchObject({ cause: { code: "23514" } });
  });
});
