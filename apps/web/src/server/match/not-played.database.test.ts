import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { accounts, events, matches, matchPlayers, matchMvpAwards, profiles, ratingHistory, squadMembers, squads, users, venues } from "@campus-ball/db";
import { and, eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setMatchNotPlayed, NOT_PLAYED_UNDO_MS } from "./not-played";
import { adjudicateNoShows, vouchAttendance } from "./attendance";
import { revealRatings, submitRating } from "../rating/service";
import { createMatchService } from "./service";
import { endMatch } from "./full-time";
import { cancelMatch } from "../qstash/service";
import { loadResultCardData } from "./result-card";
import { loadPodiumCardData } from "./podium-card";
import { notifyRatingsRevealed } from "../push/rating-events";
import { loadHistories, loadMvpAwardCounts } from "../player/service";
import { computePlayerRating } from "@campus-ball/shared/rating";

const KICKOFF = new Date("2026-10-18T12:00:00Z");
const NOW = new Date("2026-10-18T14:00:00Z");
describe("not played against PostgreSQL", () => {
  let harness: TestDatabase;
  beforeEach(async () => {
    harness ??= await createTestDatabase(); await harness.reset();
    vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(NOW);
  });
  afterEach(() => vi.useRealTimers());
  afterAll(async () => { await harness?.close(); });

  async function seed(present = true) {
    const people = await harness.db.insert(users).values(["Host", "Manager", "Member"].map(name => ({
      id: crypto.randomUUID(), name, email: `${crypto.randomUUID()}@test.example`, emailVerified: false,
    }))).returning();
    const [host, manager, member] = people;
    await harness.db.insert(profiles).values(people.map(person => ({ userId: person.id, displayName: person.name })));
    await harness.db.insert(accounts).values(people.map(person => ({ id: crypto.randomUUID(), userId: person.id, accountId: person.id, providerId: "google" })));
    const [squad] = await harness.db.insert(squads).values({ name: "Not Played FC", createdBy: host!.id,
      normalizedHandle: `not-played-${crypto.randomUUID().slice(0, 8)}` }).returning();
    await harness.db.insert(squadMembers).values(people.map((person, index) => ({ squadId: squad!.id, userId: person.id,
      role: index === 0 ? "owner" as const : index === 1 ? "manager" as const : "member" as const })));
    const [venue] = await harness.db.insert(venues).values({ name: "Field", area: "Campus", lat: 42.9, lng: -85.5 }).returning();
    const [match] = await harness.db.insert(matches).values({ slug: crypto.randomUUID(), squadId: squad!.id,
      hostId: host!.id, venueId: venue!.id, status: "completed", kickoffAt: KICKOFF, durationMin: 90,
      minPlayers: 2, ratingsRevealAt: new Date("2026-10-19T13:30:00Z") }).returning();
    const roster = await harness.db.insert(matchPlayers).values(people.map((person, index) => ({ matchId: match!.id,
      userId: person.id, source: "app" as const, rsvp: "in" as const, isVerified: true,
      attendance: present && index === 0 ? "present" as const : "unknown" as const,
      checkedInAt: present && index === 0 ? KICKOFF : null }))).returning();
    return { host: host!, manager: manager!, member: member!, squad: squad!, match: match!, roster };
  }
  async function row(id: string) { return (await harness.db.select().from(matches).where(eq(matches.id, id)))[0]!; }
  const act = (matchId: string, actorId: string, undo = false, now = NOW) => setMatchNotPlayed(harness.db, { matchId, actorId, undo, now });

  it.each(["owner", "manager"] as const)("lets a %s call off an unlocked published match before kickoff", async role => {
    const world = await seed(false);
    const actorId = role === "owner" ? world.host.id : world.manager.id;
    vi.setSystemTime(new Date(KICKOFF.getTime() - 1));
    await harness.db.update(matches).set({ status: "filling", lockedAt: null, minPlayers: 20, hostId: role === "owner" ? world.manager.id : world.host.id }).where(eq(matches.id, world.match.id));
    const service = createMatchService(harness.db);
    expect((await service.get(world.match.id, actorId)).viewer).toMatchObject({ canCancelMatch: true, canEndMatch: false, canMarkNotPlayed: false });
    expect((await service.get(world.match.id, world.member.id)).viewer.canCancelMatch).toBe(false);
    await expect(cancelMatch(harness.db, null, { matchId: world.match.id, hostId: world.member.id })).rejects.toMatchObject({ code: "forbidden" });
    await cancelMatch(harness.db, null, { matchId: world.match.id, hostId: actorId });
    expect((await row(world.match.id)).status).toBe("cancelled");
  });

  it.each([90, 180])("offers and enforces controller actions for a never-locked %s-minute match from kickoff", async durationMin => {
    const world = await seed(false);
    await harness.db.update(matches).set({ status: "filling", lockedAt: null, minPlayers: 20, durationMin }).where(eq(matches.id, world.match.id));
    vi.setSystemTime(KICKOFF);
    const service = createMatchService(harness.db);
    for (const actorId of [world.host.id, world.manager.id]) {
      expect((await service.get(world.match.id, actorId)).viewer).toMatchObject({ canCancelMatch: false, canEndMatch: true, canMarkNotPlayed: true });
      await expect(cancelMatch(harness.db, null, { matchId: world.match.id, hostId: actorId })).rejects.toMatchObject({ code: "rsvp_closed" });
    }
    expect((await service.get(world.match.id, world.member.id)).viewer).toMatchObject({ canCancelMatch: false, canEndMatch: false, canMarkNotPlayed: false });
    await expect(endMatch(harness.db, null, { matchId: world.match.id, actorId: world.member.id })).rejects.toMatchObject({ code: "forbidden" });
    await expect(act(world.match.id, world.member.id, false, KICKOFF)).rejects.toMatchObject({ code: "forbidden" });
    await endMatch(harness.db, null, { matchId: world.match.id, actorId: world.manager.id });
    expect(await row(world.match.id)).toMatchObject({ status: "completed", endedAt: KICKOFF, lockedAt: null });
    expect((await service.get(world.match.id, world.host.id)).viewer).toMatchObject({ canEndMatch: false, canMarkNotPlayed: true });
  });

  it.each(["owner", "manager"] as const)("lets a %s end or mark an unlocked match not played without depending on the stored status", async role => {
    const world = await seed(false);
    const actorId = role === "owner" ? world.host.id : world.manager.id;
    const now = new Date(KICKOFF.getTime() + 20 * 60_000);
    vi.setSystemTime(now);
    await harness.db.update(matches).set({ status: "at_risk", lockedAt: null, minPlayers: 20, hostId: role === "owner" ? world.manager.id : world.host.id }).where(eq(matches.id, world.match.id));
    await endMatch(harness.db, null, { matchId: world.match.id, actorId });
    expect((await row(world.match.id)).endedAt).toEqual(now);
    await act(world.match.id, actorId, false, now);
    expect((await row(world.match.id)).status).toBe("cancelled");
    expect((await createMatchService(harness.db).get(world.match.id, actorId)).viewer).toMatchObject({ canCancelMatch: false, canEndMatch: false, canMarkNotPlayed: false, canUndoNotPlayed: true });
  });

  it("refuses Full time at the safety close but still allows not played", async () => {
    const world = await seed(false);
    await harness.db.update(matches).set({ status: "filling", lockedAt: null, durationMin: 180 }).where(eq(matches.id, world.match.id));
    const now = new Date(KICKOFF.getTime() + 180 * 60_000);
    vi.setSystemTime(now);
    expect((await createMatchService(harness.db).get(world.match.id, world.manager.id)).viewer).toMatchObject({ canCancelMatch: false, canEndMatch: false, canMarkNotPlayed: true });
    await expect(endMatch(harness.db, null, { matchId: world.match.id, actorId: world.manager.id })).rejects.toMatchObject({ code: "rsvp_closed" });
    await act(world.match.id, world.manager.id, false, now);
  });

  it("lets the manager mark a never-locked match not played immediately at kickoff", async () => {
    const world = await seed(false);
    await harness.db.update(matches).set({ status: "filling", lockedAt: null, minPlayers: 20 }).where(eq(matches.id, world.match.id));
    await expect(act(world.match.id, world.manager.id, false, new Date(KICKOFF.getTime() - 1))).rejects.toMatchObject({ code: "rsvp_closed" });
    await act(world.match.id, world.manager.id, false, KICKOFF);
    expect(await row(world.match.id)).toMatchObject({ status: "cancelled", endedAt: null, lockedAt: null });
  });

  it("opens ratings for an actually played unlocked match after the manager ends it", async () => {
    const world = await seed();
    const now = new Date(KICKOFF.getTime() + 40 * 60_000);
    vi.setSystemTime(now);
    await harness.db.update(matches).set({ status: "filling", lockedAt: null, minPlayers: 20 }).where(eq(matches.id, world.match.id));
    await harness.db.update(matchPlayers).set({ attendance: "present", checkedInAt: KICKOFF }).where(eq(matchPlayers.matchId, world.match.id));
    await endMatch(harness.db, null, { matchId: world.match.id, actorId: world.manager.id });
    expect((await createMatchService(harness.db).get(world.match.id, world.host.id)).viewer.canRate).toBe(true);
    await expect(submitRating(harness.db, { matchId: world.match.id, raterId: world.host.id, playerId: world.roster[1]!.id,
      input: { stars: 4 }, now })).resolves.toBeDefined();
  });

  it("removes existing no-shows, suppresses every result surface and restores attendance on undo by another controller", async () => {
    const w = await seed();
    await adjudicateNoShows(harness.db, { matchId: w.match.id, now: NOW });
    expect((await loadHistories(harness.db, [w.member.id], NOW)).get(w.member.id)?.[0]?.attendance).toBe("no_show");
    await act(w.match.id, w.host.id);
    await act(w.match.id, w.host.id); // retry does not replace snapshot or extend undo
    expect((await row(w.match.id)).status).toBe("cancelled");
    expect((await loadHistories(harness.db, [w.member.id], NOW)).size).toBe(0);
    expect(await loadResultCardData(harness.db, w.match.slug, NOW)).toBeNull();
    expect(await loadPodiumCardData(harness.db, w.match.slug, NOW)).toBeNull();
    expect(await adjudicateNoShows(harness.db, { matchId: w.match.id, now: NOW })).toEqual([]);
    expect((await revealRatings(harness.db, { matchId: w.match.id, now: new Date("2026-10-20") })).status).toBe("skipped");
    await expect(submitRating(harness.db, { matchId: w.match.id, raterId: w.host.id, playerId: w.roster[1]!.id,
      input: { stars: 4 }, now: NOW })).rejects.toBeDefined();
    const detail = await createMatchService(harness.db).get(w.match.id, w.manager.id);
    expect(detail.notPlayedAt).toBe(NOW.toISOString());
    expect(detail.viewer.canUndoNotPlayed).toBe(true);
    await act(w.match.id, w.manager.id, true, new Date(NOW.getTime() + 1000));
    expect((await row(w.match.id)).cancelledAt).toBeNull();
    expect((await loadHistories(harness.db, [w.member.id], NOW)).get(w.member.id)?.[0]?.attendance).toBe("no_show");
    const undone = await harness.db.select().from(events).where(and(eq(events.matchId, w.match.id), eq(events.kind, "attendance.no_show_undone")));
    expect(undone).toHaveLength(2);
  });

  it("enforces controller authority, kickoff and the exact 72-hour undo boundary", async () => {
    const w = await seed();
    await expect(act(w.match.id, w.member.id)).rejects.toMatchObject({ code: "forbidden" });
    await expect(act(w.match.id, w.host.id, false, new Date(KICKOFF.getTime() - 1))).rejects.toMatchObject({ code: "rsvp_closed" });
    await act(w.match.id, w.manager.id);
    await expect(act(w.match.id, w.member.id, true)).rejects.toMatchObject({ code: "forbidden" });
    await expect(act(w.match.id, w.host.id, true, new Date(NOW.getTime() + NOT_PLAYED_UNDO_MS))).rejects.toMatchObject({ code: "rsvp_closed" });
    expect((await row(w.match.id)).cancelledAt).not.toBeNull();
  });

  it("cannot undo an ordinary cancellation", async () => {
    const w = await seed();
    await harness.db.update(matches).set({ cancelledAt: NOW, status: "cancelled" }).where(eq(matches.id, w.match.id));
    await expect(act(w.match.id, w.host.id, true)).rejects.toMatchObject({ code: "rsvp_closed" });
  });

  it("clears a reported off-app result without violating constraints and restores its exact revision", async () => {
    const w = await seed();
    await harness.db.update(matches).set({ opponentName: "Visitors", resultOutcome: "home_win", resultHomeScore: 2,
      resultAwayScore: 1, resultRevision: 3, resultReportedAt: NOW, resultChallengeClosesAt: new Date("2026-10-21") })
      .where(eq(matches.id, w.match.id));
    await act(w.match.id, w.host.id);
    expect((await row(w.match.id)).resultRevision).toBe(0);
    await act(w.match.id, w.manager.id, true);
    expect(await row(w.match.id)).toMatchObject({ resultRevision: 3, resultHomeScore: 2, resultAwayScore: 1 });
  });

  it("recalculates applied profile ratings when removing and restoring a revealed match", async () => {
    const w = await seed();
    await harness.db.insert(matchMvpAwards).values({ matchId: w.match.id,
      candidateMatchPlayerId: w.roster[0]!.id, voteCount: 3, awardedAt: NOW });
    expect((await loadMvpAwardCounts(harness.db, [w.host.id])).get(w.host.id)).toBe(1);
    await harness.db.insert(ratingHistory).values({ matchId: w.match.id, userId: w.host.id,
      before: 50, after: 70, matchScore: 90, raterCount: 4, ratingsStdDev: 0 });
    await harness.db.update(matches).set({ ratingsRevealedAt: NOW, status: "settled" }).where(eq(matches.id, w.match.id));
    await act(w.match.id, w.host.id);
    expect((await harness.db.select().from(profiles).where(eq(profiles.userId, w.host.id)))[0]?.rating).toBe(computePlayerRating([]));
    expect((await loadMvpAwardCounts(harness.db, [w.host.id])).size).toBe(0);
    await act(w.match.id, w.manager.id, true);
    expect((await row(w.match.id)).ratingsRevealedAt).toEqual(NOW);
    expect((await loadMvpAwardCounts(harness.db, [w.host.id])).get(w.host.id)).toBe(1);
    expect((await harness.db.select().from(profiles).where(eq(profiles.userId, w.host.id)))[0]?.rating).toBeGreaterThan(50);
  });

  it("serializes a not-played mark with attendance close and permits retry-safe undo", async () => {
    const w = await seed();
    await Promise.all([act(w.match.id, w.host.id), adjudicateNoShows(harness.db, { matchId: w.match.id, now: NOW })]);
    expect((await row(w.match.id)).cancelledAt).not.toBeNull();
    expect((await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, w.match.id)))
      .every(player => player.attendance === "unknown")).toBe(true);
    await act(w.match.id, w.manager.id, true);
    await act(w.match.id, w.manager.id, true);
    expect((await loadHistories(harness.db, [w.member.id], NOW)).get(w.member.id)?.[0]?.attendance).toBe("no_show");
  });

  it("never adjudicates no-shows or reveals an empty match; a host vouch makes a played match eligible again", async () => {
    const w = await seed(false);
    expect(await adjudicateNoShows(harness.db, { matchId: w.match.id, now: NOW })).toEqual([]);
    const late = new Date("2026-10-20T14:00:00Z");
    expect((await revealRatings(harness.db, { matchId: w.match.id, now: late })).status).toBe("skipped");
    const sender = vi.fn();
    expect(await notifyRatingsRevealed(harness.db, sender, w.match.id)).toMatchObject({ sent: 0 });
    expect(sender).not.toHaveBeenCalled();
    expect(await loadResultCardData(harness.db, w.match.slug, late)).toBeNull();
    const detail = await createMatchService(harness.db).get(w.match.id, w.host.id);
    expect(detail.attendanceUnrecorded).toBe(true);
    await vouchAttendance(harness.db, { matchId: w.match.id, playerId: w.roster[1]!.id, reporterId: w.host.id, now: late });
    expect((await row(w.match.id)).ratingsRevealedAt).toEqual(late);
    expect((await revealRatings(harness.db, { matchId: w.match.id, now: late })).status).toBe("already_revealed");
  });
});
