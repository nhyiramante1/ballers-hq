import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { events, matches, profiles, pushTokens, squadMembers, squads, users, venues } from "@campus-ball/db";

import { createMatchService, projectMatchResult } from "./service";
import { outcomeFromScore, reportMatchResult, RESULT_WINDOW_MS } from "./result";
import * as matchRepository from "./repository";

describe("CV-187 first result report", () => {
  let harness: TestDatabase;
  const kickoff = new Date("2026-09-10T10:00:00.000Z");
  const end = new Date("2026-09-10T11:30:00.000Z");

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });
  afterAll(async () => { await harness?.close(); });

  async function seed() {
    const people = await harness.db.insert(users).values([
      { id: crypto.randomUUID(), name: "Host", email: `${crypto.randomUUID()}@example.com` },
      { id: crypto.randomUUID(), name: "Home owner", email: `${crypto.randomUUID()}@example.com` },
      { id: crypto.randomUUID(), name: "Away owner", email: `${crypto.randomUUID()}@example.com` },
      { id: crypto.randomUUID(), name: "Member", email: `${crypto.randomUUID()}@example.com` },
    ]).returning();
    const [host, homeOwner, awayOwner, member] = people;
    const [venue] = await harness.db.insert(venues).values({ name: "Result pitch", area: "Test", lat: 1, lng: 1 }).returning();
    const [home, away] = await harness.db.insert(squads).values([
      { name: "Home", normalizedHandle: `home-${crypto.randomUUID()}`, createdBy: host!.id },
      { name: "Away", normalizedHandle: `away-${crypto.randomUUID()}`, createdBy: awayOwner!.id },
    ]).returning();
    await harness.db.insert(squadMembers).values([
      { squadId: home!.id, userId: homeOwner!.id, role: "owner" },
      { squadId: home!.id, userId: member!.id, role: "member" },
      { squadId: away!.id, userId: awayOwner!.id, role: "owner" },
    ]);
    const [match] = await harness.db.insert(matches).values({
      slug: `result-${crypto.randomUUID()}`, squadId: home!.id, awaySquadId: away!.id,
      awaySquadAcceptedAt: new Date("2026-09-09T10:00:00Z"), hostId: host!.id, venueId: venue!.id,
      kickoffAt: kickoff, durationMin: 90, minPlayers: 4, status: "locked",
    }).returning();
    return { match: match!, host: host!, homeOwner: homeOwner!, awayOwner: awayOwner!, member: member! };
  }

  it.each([[3, 2, "home_win"], [2, 2, "draw"], [1, 2, "away_win"]] as const)(
    "derives %s-%s as %s and commits one revision plus one audit event",
    async (homeScore, awayScore, outcome) => {
      const f = await seed();
      const now = new Date(end.getTime() + 1_000);
      await expect(reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.host.id, now,
        input: { kind: "score", expectedRevision: 0, homeScore, awayScore } }))
        .resolves.toEqual({ revision: 1 });
      const [row] = await harness.db.select().from(matches).where(eq(matches.id, f.match.id));
      expect(row).toMatchObject({ resultOutcome: outcome, resultHomeScore: homeScore,
        resultAwayScore: awayScore, resultReportedAt: now, resultRevision: 1 });
      expect(row?.resultChallengeClosesAt).toEqual(new Date(now.getTime() + RESULT_WINDOW_MS));
      const audit = await harness.db.select().from(events).where(eq(events.matchId, f.match.id));
      expect(audit).toHaveLength(1);
      expect(audit[0]).toMatchObject({ kind: "match.result_reported", userId: f.host.id,
        payload: { revision: 1, outcome, homeScore, awayScore, representedSide: "home" } });
    },
  );

  it("reviewer: rechecks the deadline using time after the lock completes", async () => {
    const f = await seed();
    const closesAt = new Date(end.getTime() + RESULT_WINDOW_MS);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(closesAt.getTime() - 1);
    const original = matchRepository.loadMatchForUpdate;
    vi.spyOn(matchRepository, "loadMatchForUpdate").mockImplementation(async (...args) => {
      const loaded = await original(...args);
      vi.setSystemTime(closesAt);
      return loaded;
    });
    await expect(reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.host.id,
      input: { kind: "outcome", expectedRevision: 0, outcome: "draw" } }))
      .rejects.toMatchObject({ code: "validation_failed" });
    const [row] = await harness.db.select().from(matches).where(eq(matches.id, f.match.id));
    expect(row?.resultRevision).toBe(0);
    expect(await harness.db.select().from(events).where(eq(events.matchId, f.match.id))).toHaveLength(0);
  });

  it.each(["home", "away"] as const)("reviewer: does not advertise reporting with an archived %s squad", async (side) => {
    const f = await seed();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(end.getTime() + 1);
    await harness.db.update(squads).set({ archivedAt: new Date() }).where(eq(squads.id,
      side === "home" ? f.match.squadId : f.match.awaySquadId!));
    await expect(reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.host.id,
      input: { kind: "outcome", expectedRevision: 0, outcome: "draw" } }, null))
      .rejects.toMatchObject({ code: "not_found" });
    expect(await harness.db.select().from(events).where(eq(events.matchId, f.match.id))).toHaveLength(0);
    const detail = await createMatchService(harness.db).get(f.match.id, f.host.id);
    expect(detail.viewer.canReportResult).toBe(false);
  });

  it("stores an outcome-only report without inventing scores", async () => {
    const f = await seed();
    await reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.homeOwner.id,
      now: new Date(end.getTime() + 1), input: { kind: "outcome", expectedRevision: 0, outcome: "away_win" } });
    const [row] = await harness.db.select().from(matches).where(eq(matches.id, f.match.id));
    expect(row).toMatchObject({ resultOutcome: "away_win", resultHomeScore: null,
      resultAwayScore: null, resultRevision: 1 });
  });

  it("allows a current home manager and a dual controller only through home authority", async () => {
    const manager = await seed();
    await harness.db.update(squadMembers).set({ role: "manager" }).where(and(
      eq(squadMembers.squadId, manager.match.squadId),
      eq(squadMembers.userId, manager.homeOwner.id),
    ));
    await expect(reportMatchResult(harness.db, { matchId: manager.match.id, actorId: manager.homeOwner.id,
      now: new Date(end.getTime() + 1), input: { kind: "outcome", expectedRevision: 0, outcome: "draw" } }))
      .resolves.toEqual({ revision: 1 });

    await harness.reset();
    const dual = await seed();
    await harness.db.insert(squadMembers).values({ squadId: dual.match.squadId,
      userId: dual.awayOwner.id, role: "manager" });
    await expect(reportMatchResult(harness.db, { matchId: dual.match.id, actorId: dual.awayOwner.id,
      now: new Date(end.getTime() + 1), input: { kind: "outcome", expectedRevision: 0, outcome: "draw" } }))
      .resolves.toEqual({ revision: 1 });
  });

  it.each(["ordinary", "pending", "declined", "cancelled"] as const)(
    "refuses a result for a %s match before writing",
    async (state) => {
      const f = await seed();
      await harness.db.update(matches).set(state === "ordinary"
        ? { awaySquadId: null, awaySquadAcceptedAt: null }
        : state === "pending" ? { awaySquadAcceptedAt: null }
          : state === "declined" ? { awaySquadAcceptedAt: null, awaySquadDeclinedAt: new Date() }
            : { cancelledAt: new Date() }).where(eq(matches.id, f.match.id));
      await expect(reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.host.id,
        now: new Date(end.getTime() + 1), input: { kind: "outcome", expectedRevision: 0, outcome: "draw" } }))
        .rejects.toMatchObject({ code: "validation_failed" });
      expect(await harness.db.select().from(events).where(eq(events.matchId, f.match.id))).toHaveLength(0);
    },
  );

  it.each(["home archived", "away archived", "home suspended", "away suspended"] as const)(
    "refuses when the %s",
    async (state) => {
      const f = await seed();
      const home = state.startsWith("home");
      await harness.db.update(squads).set(state.endsWith("archived")
        ? { archivedAt: new Date() } : { suspendedAt: new Date() })
        .where(eq(squads.id, home ? f.match.squadId : f.match.awaySquadId!));
      await expect(reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.host.id,
        now: new Date(end.getTime() + 1), input: { kind: "outcome", expectedRevision: 0, outcome: "draw" } }))
        .rejects.toMatchObject({ code: "not_found" });
      expect(await harness.db.select().from(events).where(eq(events.matchId, f.match.id))).toHaveLength(0);
    },
  );

  it("rolls back the result when its audit event cannot be appended", async () => {
    const f = await seed();
    vi.spyOn(matchRepository, "recordEvent").mockRejectedValueOnce(new Error("audit unavailable"));
    await expect(reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.host.id,
      now: new Date(end.getTime() + 1), input: { kind: "outcome", expectedRevision: 0, outcome: "draw" } }, null))
      .rejects.toThrow("audit unavailable");
    expect((await harness.db.select().from(matches).where(eq(matches.id, f.match.id)))[0]?.resultRevision).toBe(0);
    expect(await harness.db.select().from(events).where(eq(events.matchId, f.match.id))).toHaveLength(0);
  });

  it("keeps the committed report when push delivery fails", async () => {
    const f = await seed();
    await harness.db.insert(profiles).values({ userId: f.awayOwner.id, displayName: "Away owner" });
    await harness.db.insert(pushTokens).values({ userId: f.awayOwner.id, token: "away-device", platform: "ios" });
    const failingSender = vi.fn(async () => { throw new Error("push unavailable"); });
    await expect(reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.host.id,
      now: new Date(end.getTime() + 1), input: { kind: "outcome", expectedRevision: 0, outcome: "draw" } }, failingSender))
      .resolves.toEqual({ revision: 1 });
    expect(failingSender).toHaveBeenCalledOnce();
    expect(failingSender).toHaveBeenCalledWith(["away-device"], expect.objectContaining({
      title: "Match result reported",
      body: expect.stringContaining("a draw"),
    }));
    expect((await harness.db.select().from(matches).where(eq(matches.id, f.match.id)))[0]?.resultRevision).toBe(1);
  });

  it.each([
    ["before final whistle", new Date(end.getTime() - 1)],
    ["at report close", new Date(end.getTime() + RESULT_WINDOW_MS)],
  ])("refuses %s without a row or event change", async (_label, now) => {
    const f = await seed();
    await expect(reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.host.id, now,
      input: { kind: "outcome", expectedRevision: 0, outcome: "draw" } }))
      .rejects.toMatchObject({ code: "validation_failed" });
    expect((await harness.db.select().from(matches).where(eq(matches.id, f.match.id)))[0]?.resultRevision).toBe(0);
    expect(await harness.db.select().from(events).where(eq(events.matchId, f.match.id))).toHaveLength(0);
  });

  it.each(["awayOwner", "member"] as const)("refuses the %s", async (actor) => {
    const f = await seed();
    await expect(reportMatchResult(harness.db, { matchId: f.match.id, actorId: f[actor].id,
      now: new Date(end.getTime() + 1), input: { kind: "outcome", expectedRevision: 0, outcome: "draw" } }))
      .rejects.toMatchObject({ code: "forbidden" });
  });

  it("makes a stale or repeated report explicit and preserves the committed state", async () => {
    const f = await seed();
    const now = new Date(end.getTime() + 1);
    await reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.host.id, now,
      input: { kind: "outcome", expectedRevision: 0, outcome: "home_win" } });
    await expect(reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.host.id, now,
      input: { kind: "outcome", expectedRevision: 0, outcome: "away_win" } }))
      .rejects.toMatchObject({ code: "lineup_conflict" });
    expect((await harness.db.select().from(matches).where(eq(matches.id, f.match.id)))[0])
      .toMatchObject({ resultOutcome: "home_win", resultRevision: 1 });
    expect(await harness.db.select().from(events).where(eq(events.matchId, f.match.id))).toHaveLength(1);
  });

  it("derives finality exactly at challenge close without a read-side write", async () => {
    const f = await seed();
    const now = new Date(end.getTime() + 1);
    await reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.host.id, now,
      input: { kind: "outcome", expectedRevision: 0, outcome: "draw" } });
    const [row] = await harness.db.select().from(matches).where(eq(matches.id, f.match.id));
    expect(projectMatchResult(row!, new Date(now.getTime() + RESULT_WINDOW_MS - 1))?.status).toBe("pending");
    expect(projectMatchResult(row!, new Date(now.getTime() + RESULT_WINDOW_MS))?.status).toBe("final");
    expect((await harness.db.select().from(matches).where(eq(matches.id, f.match.id)))[0]?.resultRevision).toBe(1);
  });

  it("projects unreported and closed-unreported states with the matching report capability", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const f = await seed();
    vi.setSystemTime(new Date(end.getTime() + 1));
    expect(await createMatchService(harness.db).get(f.match.id, f.host.id)).toMatchObject({
      result: { status: "unreported", revision: 0 }, viewer: { canReportResult: true },
    });
    vi.setSystemTime(new Date(end.getTime() + RESULT_WINDOW_MS));
    expect(await createMatchService(harness.db).get(f.match.id, f.host.id)).toMatchObject({
      result: { status: "closed_unreported", revision: 0 }, viewer: { canReportResult: false },
    });
  });

  it("keeps score derivation exhaustive", () => {
    expect(outcomeFromScore(2, 1)).toBe("home_win");
    expect(outcomeFromScore(1, 1)).toBe("draw");
    expect(outcomeFromScore(1, 2)).toBe("away_win");
  });
});
