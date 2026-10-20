import { loadResultCardData } from "./result-card";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { events, matchPlayers, matches, profiles, pushTokens, squadMembers, squads, users, venues } from "@campus-ball/db";

import { createMatchService, projectMatchResult } from "./service";
import {
  disputeMatchResult,
  outcomeFromScore,
  reportMatchResult,
  RESULT_CHALLENGE_MS,
  RESULT_WINDOW_MS,
  withdrawMatchResultDispute,
} from "./result";
import * as matchRepository from "./repository";
import * as matchEvents from "../push/match-events";
import { getPublicMatch } from "./guest";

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
      { id: crypto.randomUUID(), name: "Organiser", email: `${crypto.randomUUID()}@example.com` },
    ]).returning();
    const [host, homeOwner, awayOwner, member, organizer] = people;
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
    return { match: match!, host: host!, homeOwner: homeOwner!, awayOwner: awayOwner!,
      member: member!, organizer: organizer! };
  }

  it("lets the home side report a final score against a squad not on the app (owner, 2026-10-14)", async () => {
    const f = await seed();
    await harness.db.update(matches).set({ awaySquadId: null, awaySquadAcceptedAt: null, opponentName: "Caucasian Invasion" })
      .where(eq(matches.id, f.match.id));
    const now = new Date(end.getTime() + 60_000);
    const service = createMatchService(harness.db);
    vi.setSystemTime(now);
    const before = await service.get(f.match.id, f.homeOwner.id);
    expect(before.viewer.canReportResult).toBe(true);
    expect((await service.get(f.match.id, f.member.id)).viewer.canReportResult).toBe(false);

    await expect(reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.homeOwner.id, now,
      input: { kind: "score", expectedRevision: 0, homeScore: 5, awayScore: 2 } }, null)).resolves.toEqual({ revision: 1 });
    await expect(reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.member.id, now,
      input: { kind: "score", expectedRevision: 1, homeScore: 9, awayScore: 0 } }, null))
      .rejects.toMatchObject({ code: "forbidden" });

    const [row] = await harness.db.select().from(matches).where(eq(matches.id, f.match.id));
    expect(projectMatchResult(row!, now)).toMatchObject({ status: "final", homeScore: 5, awayScore: 2 });
    const after = await service.get(f.match.id, f.homeOwner.id);
    expect(after.viewer.canCorrectResult).toBe(true);
    expect(after.viewer.canDisputeResult).toBe(false);
    vi.useRealTimers();
  });

  it("lets the home side score a squad-only game, final at once, named by kit (owner, 2026-10-18)", async () => {
    const f = await seed();
    await harness.db.update(matches).set({ awaySquadId: null, awaySquadAcceptedAt: null, opponentName: null,
      teamAColour: "black", teamBColour: "white" }).where(eq(matches.id, f.match.id));
    const now = new Date(end.getTime() + 60_000);
    const service = createMatchService(harness.db);
    vi.setSystemTime(now);
    expect((await service.get(f.match.id, f.homeOwner.id)).viewer.canReportResult).toBe(true);
    expect((await service.get(f.match.id, f.member.id)).viewer.canReportResult).toBe(false);

    await expect(reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.homeOwner.id, now,
      input: { kind: "score", expectedRevision: 0, homeScore: 3, awayScore: 1 } }, null)).resolves.toEqual({ revision: 1 });
    const [row] = await harness.db.select().from(matches).where(eq(matches.id, f.match.id));
    expect(projectMatchResult(row!, now)).toMatchObject({ status: "final", homeScore: 3, awayScore: 1 });
    const after = await service.get(f.match.id, f.homeOwner.id);
    expect(after.viewer.canCorrectResult).toBe(true);
    expect(after.viewer.canDisputeResult).toBe(false);
    await expect(reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.homeOwner.id, now,
      input: { kind: "score", expectedRevision: 1, homeScore: 3, awayScore: 2 } }, null)).resolves.toEqual({ revision: 2 });
    const summary = (await service.list(f.homeOwner.id)).find(match => match.id === f.match.id);
    expect(summary?.resultTeamColours).toEqual({ a: "black", b: "white" });
    expect(summary).not.toHaveProperty("lineup");
    expect(summary).not.toHaveProperty("players");

    // The card is drawn only for a match somebody played (#270).
    await harness.db.delete(matchPlayers).where(and(eq(matchPlayers.matchId, f.match.id), eq(matchPlayers.userId, f.host.id)));
    await harness.db.insert(matchPlayers).values({ matchId: f.match.id, userId: f.host.id, squadId: f.match.squadId,
      source: "app", rsvp: "in", attendance: "present", isVerified: true });
    const card = await loadResultCardData(harness.db, row!.slug, now);
    expect(card?.score).toEqual({ home: 3, away: 2, pending: false });
    expect(card?.home).toMatchObject({ name: "Black", kit: "black", crest: null });
    expect(card?.away).toMatchObject({ name: "White", kit: "white", crest: null });
    vi.useRealTimers();
  });

  async function makeOrganizerMatch(f: Awaited<ReturnType<typeof seed>>) {
    await harness.db.update(matches).set({
      organizerUserId: f.organizer.id,
      hostId: f.organizer.id,
      homeSquadAcceptedAt: new Date("2026-09-09T09:00:00Z"),
    }).where(eq(matches.id, f.match.id));
  }

  it("gives report and correction exclusively to the non-player organiser and stores the reporter", async () => {
    const f = await seed();
    await makeOrganizerMatch(f);
    const now = new Date(end.getTime() + 1_000);

    expect(await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, f.match.id), eq(matchPlayers.userId, f.organizer.id),
    ))).toHaveLength(0);
    for (const actorId of [f.homeOwner.id, f.awayOwner.id]) {
      await expect(reportMatchResult(harness.db, { matchId: f.match.id, actorId, now,
        input: { kind: "outcome", expectedRevision: 0, outcome: "draw" } }, null))
        .rejects.toMatchObject({ code: "forbidden" });
    }

    await expect(reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.organizer.id, now,
      input: { kind: "outcome", expectedRevision: 0, outcome: "draw" } }, null))
      .resolves.toEqual({ revision: 1 });
    await expect(reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.organizer.id,
      now: new Date(now.getTime() + 1_000),
      input: { kind: "score", expectedRevision: 1, homeScore: 2, awayScore: 1 } }, null))
      .resolves.toEqual({ revision: 2 });

    const [row] = await harness.db.select().from(matches).where(eq(matches.id, f.match.id));
    expect(row).toMatchObject({ resultReportedBy: f.organizer.id, resultRevision: 2,
      resultOutcome: "home_win" });
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(now.getTime() + 1_000);
    const detail = await createMatchService(harness.db).get(f.match.id, f.organizer.id);
    expect(detail.viewer).toMatchObject({ isOrganizer: true, canCorrectResult: true,
      canDisputeResult: false });
  });

  it.each(["homeOwner", "awayOwner"] as const)(
    "lets the %s challenge an organiser-filed result",
    async chair => {
      const f = await seed();
      await makeOrganizerMatch(f);
      const now = new Date(end.getTime() + 1_000);
      await reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.organizer.id, now,
        input: { kind: "outcome", expectedRevision: 0, outcome: "draw" } }, null);

      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(now.getTime() + 1_000);
      const detail = await createMatchService(harness.db).get(f.match.id, f[chair].id, undefined, true);
      expect(detail.viewer.canDisputeResult).toBe(true);
      const legacyDetail = await createMatchService(harness.db).get(
        f.match.id, f[chair].id, undefined, false,
      );
      expect(legacyDetail.viewer.canDisputeResult).toBe(chair === "awayOwner");
      await expect(disputeMatchResult(harness.db, { matchId: f.match.id, actorId: f[chair].id,
        now: new Date(now.getTime() + 1_000), input: { expectedRevision: 1 } }, null))
        .resolves.toEqual({ revision: 2 });
      const [stored] = await harness.db.select().from(matches).where(eq(matches.id, f.match.id));
      expect(stored?.resultDisputedBySquadId).toBe(
        chair === "homeOwner" ? f.match.squadId : f.match.awaySquadId,
      );
      expect((await createMatchService(harness.db).get(f.match.id, f[chair].id, undefined, true)).result)
        .toMatchObject({ disputedBySide: chair === "homeOwner" ? "home" : "away" });
      const [audit] = await harness.db.select().from(events).where(and(
        eq(events.matchId, f.match.id), eq(events.kind, "match.result_disputed"),
      ));
      expect(audit).toMatchObject({ userId: f[chair].id,
        payload: { representedSide: chair === "homeOwner" ? "home" : "away" } });
    },
  );

  it("requires a dual-squad controller to name the side and only lets that side withdraw", async () => {
    const f = await seed();
    await makeOrganizerMatch(f);
    if (!f.match.awaySquadId) throw new Error("Missing away squad");
    await harness.db.insert(squadMembers).values({
      squadId: f.match.awaySquadId, userId: f.homeOwner.id, role: "manager",
    });
    const now = new Date(end.getTime() + 1_000);
    await reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.organizer.id, now,
      input: { kind: "outcome", expectedRevision: 0, outcome: "draw" } }, null);

    await expect(disputeMatchResult(harness.db, { matchId: f.match.id, actorId: f.homeOwner.id,
      now: new Date(now.getTime() + 1), input: { expectedRevision: 1 } }, null))
      .rejects.toMatchObject({ code: "validation_failed" });
    await disputeMatchResult(harness.db, { matchId: f.match.id, actorId: f.homeOwner.id,
      now: new Date(now.getTime() + 2),
      input: { expectedRevision: 1, actingSquadId: f.match.squadId } }, null);

    await expect(withdrawMatchResultDispute(harness.db, {
      matchId: f.match.id, actorId: f.homeOwner.id, now: new Date(now.getTime() + 3),
      input: { expectedRevision: 2, actingSquadId: f.match.awaySquadId },
    }, null)).rejects.toMatchObject({ code: "forbidden" });
    await expect(withdrawMatchResultDispute(harness.db, {
      matchId: f.match.id, actorId: f.homeOwner.id, now: new Date(now.getTime() + 4),
      input: { expectedRevision: 2, actingSquadId: f.match.squadId },
    }, null)).resolves.toEqual({ revision: 3 });
  });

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
      expect(row?.resultChallengeClosesAt).toEqual(new Date(now.getTime() + RESULT_CHALLENGE_MS));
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

  // An ordinary squad-only match can now carry a score (#280); its test is above.
  it.each(["pending", "declined", "cancelled"] as const)(
    "refuses a result for a %s match before writing",
    async (state) => {
      const f = await seed();
      await harness.db.update(matches).set(state === "pending" ? { awaySquadAcceptedAt: null }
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
    expect(projectMatchResult(row!, new Date(now.getTime() + RESULT_CHALLENGE_MS - 1))?.status).toBe("pending");
    expect(projectMatchResult(row!, new Date(now.getTime() + RESULT_CHALLENGE_MS))?.status).toBe("final");
    expect((await harness.db.select().from(matches).where(eq(matches.id, f.match.id)))[0]?.resultRevision).toBe(1);
  });

  it("shows contested results to both squads, withholds them from outsiders, and publishes only final facts", async () => {
    const f = await seed();
    const reportedAt = new Date(end.getTime() + 1_000);
    const challengeClosesAt = new Date(reportedAt.getTime() + RESULT_CHALLENGE_MS);
    await reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.host.id, now: reportedAt,
      input: { kind: "score", expectedRevision: 0, homeScore: 3, awayScore: 2 } }, null);
    const [outsider] = await harness.db.insert(users).values({ id: crypto.randomUUID(), name: "Outsider",
      email: `${crypto.randomUUID()}@example.com` }).returning();
    await harness.db.insert(matchPlayers).values({ matchId: f.match.id, userId: outsider!.id,
      squadId: f.match.squadId, rsvp: "in", isVerified: true });
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(reportedAt);
    const service = createMatchService(harness.db);

    expect((await service.get(f.match.id, f.homeOwner.id)).result).toMatchObject({ status: "pending", homeScore: 3, awayScore: 2 });
    expect((await service.get(f.match.id, f.awayOwner.id)).result).toMatchObject({ status: "pending", homeScore: 3, awayScore: 2 });
    expect((await service.get(f.match.id, f.member.id)).result).toMatchObject({ status: "pending" });
    expect((await service.get(f.match.id, outsider!.id)).result).toBeNull();
    expect((await getPublicMatch(harness.db, f.match.slug)).result).toBeNull();

    await harness.db.update(squads).set({ archivedAt: reportedAt }).where(eq(squads.id, f.match.squadId));
    expect((await service.get(f.match.id, f.member.id)).result).toBeNull();
    await harness.db.update(squads).set({ archivedAt: null }).where(eq(squads.id, f.match.squadId));
    expect((await service.get(f.match.id, f.member.id)).result).toMatchObject({ status: "pending" });
    await harness.db.update(squads).set({ archivedAt: reportedAt }).where(eq(squads.id, f.match.awaySquadId!));
    expect((await service.get(f.match.id, f.awayOwner.id)).result).toBeNull();
    await harness.db.update(squads).set({ archivedAt: null }).where(eq(squads.id, f.match.awaySquadId!));
    expect((await service.get(f.match.id, f.awayOwner.id)).result).toMatchObject({ status: "pending" });

    vi.setSystemTime(challengeClosesAt);
    expect((await service.get(f.match.id, outsider!.id)).result).toMatchObject({ status: "final", homeScore: 3, awayScore: 2 });
    expect((await getPublicMatch(harness.db, f.match.slug)).result).toEqual({
      status: "final", outcome: "home_win", forfeitedSide: null, homeScore: 3, awayScore: 2,
      homeName: "Home", awayName: "Away",
    });
  });

  it("never publishes a disputed claim, including after its challenge deadline", async () => {
    const f = await seed();
    const reportedAt = new Date(end.getTime() + 1_000);
    await reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.host.id, now: reportedAt,
      input: { kind: "outcome", expectedRevision: 0, outcome: "home_win" } }, null);
    await disputeMatchResult(harness.db, { matchId: f.match.id, actorId: f.awayOwner.id,
      now: new Date(reportedAt.getTime() + 1), input: { expectedRevision: 1 } }, null);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(reportedAt.getTime() + RESULT_CHALLENGE_MS));
    expect((await getPublicMatch(harness.db, f.match.slug)).result).toBeNull();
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

  it("corrects the canonical result, restarts its challenge window, and preserves an active dispute", async () => {
    const f = await seed();
    const reportedAt = new Date(end.getTime() + 1_000);
    const disputedAt = new Date(reportedAt.getTime() + 1_000);
    const correctedAt = new Date(disputedAt.getTime() + 1_000);
    await reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.host.id, now: reportedAt,
      input: { kind: "score", expectedRevision: 0, homeScore: 3, awayScore: 1 } }, null);
    await disputeMatchResult(harness.db, { matchId: f.match.id, actorId: f.awayOwner.id, now: disputedAt,
      input: { expectedRevision: 1 } }, null);
    await expect(reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.homeOwner.id, now: correctedAt,
      input: { kind: "outcome", expectedRevision: 2, outcome: "draw" } }, null))
      .resolves.toEqual({ revision: 3 });

    const [row] = await harness.db.select().from(matches).where(eq(matches.id, f.match.id));
    expect(row).toMatchObject({
      resultOutcome: "draw", resultHomeScore: null, resultAwayScore: null,
      resultReportedAt: correctedAt, resultDisputedAt: disputedAt, resultRevision: 3,
    });
    expect(row?.resultChallengeClosesAt).toEqual(new Date(correctedAt.getTime() + RESULT_CHALLENGE_MS));
    expect((await harness.db.select({ kind: events.kind }).from(events).where(eq(events.matchId, f.match.id)))
      .map((event) => event.kind)).toEqual([
        "match.result_reported", "match.result_disputed", "match.result_corrected",
      ]);

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(correctedAt);
    expect(await createMatchService(harness.db).get(f.match.id, f.homeOwner.id)).toMatchObject({
      result: { status: "disputed", revision: 3, disputeWindowOpen: true },
      viewer: { canCorrectResult: true, canDisputeResult: false, canWithdrawResultDispute: false },
    });
    expect(await createMatchService(harness.db).get(f.match.id, f.awayOwner.id)).toMatchObject({
      result: { status: "disputed", revision: 3, disputeWindowOpen: true },
      viewer: { canCorrectResult: false, canDisputeResult: false, canWithdrawResultDispute: true },
    });
    vi.setSystemTime(new Date(correctedAt.getTime() + RESULT_CHALLENGE_MS));
    expect(await createMatchService(harness.db).get(f.match.id, f.homeOwner.id)).toMatchObject({
      result: { status: "disputed", disputeWindowOpen: false },
      viewer: { canWithdrawResultDispute: false },
    });
  });

  it("lets away withdraw and dispute again without restarting the current challenge deadline", async () => {
    const f = await seed();
    const reportedAt = new Date(end.getTime() + 1_000);
    const challengeClosesAt = new Date(reportedAt.getTime() + RESULT_CHALLENGE_MS);
    await reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.host.id, now: reportedAt,
      input: { kind: "outcome", expectedRevision: 0, outcome: "away_win" } }, null);
    await expect(disputeMatchResult(harness.db, { matchId: f.match.id, actorId: f.awayOwner.id,
      now: new Date(reportedAt.getTime() + 1), input: { expectedRevision: 1 } }, null))
      .resolves.toEqual({ revision: 2 });
    await expect(withdrawMatchResultDispute(harness.db, { matchId: f.match.id, actorId: f.awayOwner.id,
      now: new Date(reportedAt.getTime() + 2), input: { expectedRevision: 2 } }, null))
      .resolves.toEqual({ revision: 3 });
    await expect(disputeMatchResult(harness.db, { matchId: f.match.id, actorId: f.awayOwner.id,
      now: new Date(reportedAt.getTime() + 3), input: { expectedRevision: 3 } }, null))
      .resolves.toEqual({ revision: 4 });

    const [row] = await harness.db.select().from(matches).where(eq(matches.id, f.match.id));
    expect(row?.resultChallengeClosesAt).toEqual(challengeClosesAt);
    expect(row?.resultRevision).toBe(4);
    await expect(withdrawMatchResultDispute(harness.db, { matchId: f.match.id, actorId: f.awayOwner.id,
      now: challengeClosesAt, input: { expectedRevision: 4 } }, null))
      .rejects.toMatchObject({ code: "validation_failed" });
    expect(await harness.db.select().from(events).where(eq(events.matchId, f.match.id))).toHaveLength(4);
  });

  it("serializes same-revision away disputes into one commit and one explicit conflict", async () => {
    const f = await seed();
    const now = new Date(end.getTime() + 1_000);
    await reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.host.id, now,
      input: { kind: "outcome", expectedRevision: 0, outcome: "home_win" } }, null);
    const writes = await Promise.allSettled([
      disputeMatchResult(harness.db, { matchId: f.match.id, actorId: f.awayOwner.id,
        now: new Date(now.getTime() + 1), input: { expectedRevision: 1 } }, null),
      disputeMatchResult(harness.db, { matchId: f.match.id, actorId: f.awayOwner.id,
        now: new Date(now.getTime() + 1), input: { expectedRevision: 1 } }, null),
    ]);
    expect(writes.filter((write) => write.status === "fulfilled")).toHaveLength(1);
    const rejected = writes.find((write) => write.status === "rejected");
    expect(rejected).toMatchObject({ status: "rejected", reason: { code: "lineup_conflict" } });
    expect((await harness.db.select().from(matches).where(eq(matches.id, f.match.id)))[0]?.resultRevision).toBe(2);
    expect(await harness.db.select().from(events).where(eq(events.matchId, f.match.id))).toHaveLength(2);
  });

  it("refuses wrong-side, repeated, stale, and post-deadline dispute writes without extra effects", async () => {
    const f = await seed();
    const reportedAt = new Date(end.getTime() + 1_000);
    await reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.host.id, now: reportedAt,
      input: { kind: "outcome", expectedRevision: 0, outcome: "draw" } }, null);
    await expect(disputeMatchResult(harness.db, { matchId: f.match.id, actorId: f.homeOwner.id,
      now: new Date(reportedAt.getTime() + 1), input: { expectedRevision: 1 } }, null))
      .rejects.toMatchObject({ code: "forbidden" });
    await disputeMatchResult(harness.db, { matchId: f.match.id, actorId: f.awayOwner.id,
      now: new Date(reportedAt.getTime() + 1), input: { expectedRevision: 1 } }, null);
    await expect(disputeMatchResult(harness.db, { matchId: f.match.id, actorId: f.awayOwner.id,
      now: new Date(reportedAt.getTime() + 2), input: { expectedRevision: 2 } }, null))
      .rejects.toMatchObject({ code: "validation_failed" });
    await expect(withdrawMatchResultDispute(harness.db, { matchId: f.match.id, actorId: f.awayOwner.id,
      now: new Date(reportedAt.getTime() + 2), input: { expectedRevision: 1 } }, null))
      .rejects.toMatchObject({ code: "lineup_conflict" });
    await expect(withdrawMatchResultDispute(harness.db, { matchId: f.match.id, actorId: f.awayOwner.id,
      now: new Date(reportedAt.getTime() + RESULT_CHALLENGE_MS), input: { expectedRevision: 2 } }, null))
      .rejects.toMatchObject({ code: "validation_failed" });
    expect(await harness.db.select().from(events).where(eq(events.matchId, f.match.id))).toHaveLength(2);
  });

  it("refuses a correction exactly at the report deadline without clearing the prior result", async () => {
    const f = await seed();
    const reportedAt = new Date(end.getTime() + 1_000);
    await reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.host.id, now: reportedAt,
      input: { kind: "outcome", expectedRevision: 0, outcome: "home_win" } }, null);
    await expect(reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.homeOwner.id,
      now: new Date(end.getTime() + RESULT_WINDOW_MS),
      input: { kind: "outcome", expectedRevision: 1, outcome: "away_win" } }, null))
      .rejects.toMatchObject({ code: "validation_failed" });
    expect((await harness.db.select().from(matches).where(eq(matches.id, f.match.id)))[0])
      .toMatchObject({ resultOutcome: "home_win", resultRevision: 1 });
    expect(await harness.db.select().from(events).where(eq(events.matchId, f.match.id))).toHaveLength(1);
  });

  it("notifies the away controllers on correction and home controllers on dispute changes", async () => {
    const f = await seed();
    await harness.db.insert(profiles).values([
      { userId: f.host.id, displayName: "Host" },
      { userId: f.homeOwner.id, displayName: "Home owner" },
      { userId: f.awayOwner.id, displayName: "Away owner" },
    ]);
    await harness.db.insert(pushTokens).values([
      { userId: f.host.id, token: "host-device", platform: "ios" },
      { userId: f.homeOwner.id, token: "home-device", platform: "ios" },
      { userId: f.awayOwner.id, token: "away-device", platform: "ios" },
    ]);
    const sender = vi.fn(async (tokens: readonly string[]) => tokens.map((token) => ({
      token, status: 200, outcome: "delivered" as const,
    })));
    const reportedAt = new Date(end.getTime() + 1_000);
    await reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.host.id, now: reportedAt,
      input: { kind: "outcome", expectedRevision: 0, outcome: "draw" } }, null);
    await reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.homeOwner.id,
      now: new Date(reportedAt.getTime() + 1),
      input: { kind: "score", expectedRevision: 1, homeScore: 1, awayScore: 0 } }, sender);
    expect(sender).toHaveBeenLastCalledWith(["away-device"], expect.objectContaining({
      title: "Match result corrected",
    }));

    await disputeMatchResult(harness.db, { matchId: f.match.id, actorId: f.awayOwner.id,
      now: new Date(reportedAt.getTime() + 2), input: { expectedRevision: 2 } }, sender);
    expect(sender).toHaveBeenLastCalledWith(expect.arrayContaining(["host-device", "home-device"]),
      expect.objectContaining({ title: "Match result disputed" }));
    await withdrawMatchResultDispute(harness.db, { matchId: f.match.id, actorId: f.awayOwner.id,
      now: new Date(reportedAt.getTime() + 3), input: { expectedRevision: 3 } }, sender);
    expect(sender).toHaveBeenLastCalledWith(expect.arrayContaining(["host-device", "home-device"]),
      expect.objectContaining({ title: "Result dispute withdrawn" }));
    expect(sender).toHaveBeenCalledTimes(3);
  });

  it("captures away result recipients before a post-commit role change", async () => {
    const f = await seed();
    await harness.db.insert(profiles).values({ userId: f.awayOwner.id, displayName: "Away owner" });
    await harness.db.insert(pushTokens).values({ userId: f.awayOwner.id,
      token: "away-snapshot-device", platform: "ios" });
    const sender = vi.fn(async () => []);
    const deliver = matchEvents.notifyMatchResultReported;
    vi.spyOn(matchEvents, "notifyMatchResultReported").mockImplementation(async (...params) => {
      await harness.db.update(squadMembers).set({ role: "member" }).where(and(
        eq(squadMembers.squadId, f.match.awaySquadId!),
        eq(squadMembers.userId, f.awayOwner.id),
      ));
      return deliver(...params);
    });

    await reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.host.id,
      now: new Date(end.getTime() + 1),
      input: { kind: "outcome", expectedRevision: 0, outcome: "draw" } }, sender);
    expect(sender).toHaveBeenCalledWith(["away-snapshot-device"], expect.any(Object));
    const [membership] = await harness.db.select({ role: squadMembers.role }).from(squadMembers)
      .where(and(eq(squadMembers.squadId, f.match.awaySquadId!), eq(squadMembers.userId, f.awayOwner.id)));
    expect(membership?.role).toBe("member");
  });

  it("captures home dispute recipients before a post-commit role change", async () => {
    const f = await seed();
    await harness.db.insert(profiles).values({ userId: f.homeOwner.id, displayName: "Home owner" });
    await harness.db.insert(pushTokens).values({ userId: f.homeOwner.id,
      token: "home-snapshot-device", platform: "ios" });
    await reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.host.id,
      now: new Date(end.getTime() + 1),
      input: { kind: "outcome", expectedRevision: 0, outcome: "draw" } }, null);
    const sender = vi.fn(async () => []);
    const deliver = matchEvents.notifyMatchResultDisputeChanged;
    vi.spyOn(matchEvents, "notifyMatchResultDisputeChanged").mockImplementation(async (...params) => {
      await harness.db.update(squadMembers).set({ role: "member" }).where(and(
        eq(squadMembers.squadId, f.match.squadId),
        eq(squadMembers.userId, f.homeOwner.id),
      ));
      return deliver(...params);
    });

    await disputeMatchResult(harness.db, { matchId: f.match.id, actorId: f.awayOwner.id,
      now: new Date(end.getTime() + 2), input: { expectedRevision: 1 } }, sender);
    expect(sender).toHaveBeenCalledWith(["home-snapshot-device"], expect.any(Object));
    const [membership] = await harness.db.select({ role: squadMembers.role }).from(squadMembers)
      .where(and(eq(squadMembers.squadId, f.match.squadId), eq(squadMembers.userId, f.homeOwner.id)));
    expect(membership?.role).toBe("member");
  });

  it("rechecks current side authority for correction and dispute after the match lock", async () => {
    const f = await seed();
    if (!f.match.awaySquadId) throw new Error("Missing away squad");
    const now = new Date(end.getTime() + 1_000);
    await reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.host.id, now,
      input: { kind: "outcome", expectedRevision: 0, outcome: "draw" } }, null);
    await harness.db.update(squadMembers).set({ role: "member" }).where(and(
      eq(squadMembers.squadId, f.match.squadId), eq(squadMembers.userId, f.homeOwner.id),
    ));
    await expect(reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.homeOwner.id,
      now: new Date(now.getTime() + 1),
      input: { kind: "outcome", expectedRevision: 1, outcome: "home_win" } }, null))
      .rejects.toMatchObject({ code: "forbidden" });
    await harness.db.update(squadMembers).set({ role: "member" }).where(and(
      eq(squadMembers.squadId, f.match.awaySquadId), eq(squadMembers.userId, f.awayOwner.id),
    ));
    await expect(disputeMatchResult(harness.db, { matchId: f.match.id, actorId: f.awayOwner.id,
      now: new Date(now.getTime() + 1), input: { expectedRevision: 1 } }, null))
      .rejects.toMatchObject({ code: "forbidden" });
    expect(await harness.db.select().from(events).where(eq(events.matchId, f.match.id))).toHaveLength(1);
  });

  it("keeps score derivation exhaustive", () => {
    expect(outcomeFromScore(2, 1)).toBe("home_win");
    expect(outcomeFromScore(1, 1)).toBe("draw");
    expect(outcomeFromScore(1, 2)).toBe("away_win");
  });

  it("stores each walkover shape without inventing scores or changing attendance", async () => {
    const f = await seed();
    const now = new Date(end.getTime() + 1_000);
    const beforePlayers = await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, f.match.id));

    for (const [index, [forfeitedSide, outcome]] of
      ([['home', 'away_win'], ['away', 'home_win'], ['both', null]] as const).entries()) {
      await reportMatchResult(harness.db, { matchId: f.match.id, actorId: f.host.id,
        now: new Date(now.getTime() + index),
        input: { kind: 'forfeit', expectedRevision: index, forfeitedSide } }, null);
      const [row] = await harness.db.select().from(matches).where(eq(matches.id, f.match.id));
      expect(row).toMatchObject({ resultRevision: index + 1, resultForfeitedSide: forfeitedSide,
        resultOutcome: outcome, resultHomeScore: null, resultAwayScore: null });
      expect(projectMatchResult(row!, now)).toMatchObject({ forfeitedSide, outcome });
    }
    expect(await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, f.match.id)))
      .toEqual(beforePlayers);
  });

  it("suggests only the side below its own checked-in minimum after kickoff", async () => {
    const f = await seed();
    await harness.db.update(matches).set({
      homeMinPlayers: 2, awayMinPlayers: 2, homeSharesLineup: true, awaySharesLineup: true,
    }).where(eq(matches.id, f.match.id));
    await harness.db.insert(matchPlayers).values([
      { matchId: f.match.id, squadId: f.match.squadId, userId: f.homeOwner.id,
        rsvp: 'in', checkedInAt: kickoff },
      { matchId: f.match.id, squadId: f.match.squadId, userId: f.member.id, rsvp: 'in' },
      { matchId: f.match.id, squadId: f.match.awaySquadId, userId: f.awayOwner.id,
        rsvp: 'in', checkedInAt: kickoff },
      { matchId: f.match.id, squadId: f.match.awaySquadId, guestName: 'Away guest',
        source: 'host_added', rsvp: 'in', checkedInAt: kickoff },
    ]);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(end.getTime() + 1);

    const detail = await createMatchService(harness.db).get(f.match.id, f.host.id);
    expect(detail.result?.forfeitSuggestedFor).toEqual(['home']);
  });
});
