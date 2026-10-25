import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { events, matches, matchPlayers, profiles, squadMembers, squads, users, venues } from "@campus-ball/db";
import { and, eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { endMatch, undoFullTime } from "./full-time";
import { createMatchService } from "./service";
import { scheduleMatchReminders, scheduleRatingReveal, recordReminderDue } from "../qstash/service";
import { syncMatchClockJobs } from "../qstash/match-clock";
import { latestClockEvent } from "./clock-record";
import type { QStashClient } from "../qstash/client";
vi.mock("./result-card-warm", () => ({ scheduleResultCardWarm: vi.fn() }));

const KICKOFF = new Date("2026-10-18T12:00:00Z");
const END = new Date("2026-10-18T13:00:00Z");
describe("Full time undo against PostgreSQL", () => {
  let harness: TestDatabase;
  beforeEach(async () => {
    harness ??= await createTestDatabase(); await harness.reset();
    vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(END);
    vi.stubEnv("BETTER_AUTH_URL", "https://ball.example");
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });
  afterAll(async () => { await harness?.close(); });

  async function seed() {
    const people = await harness.db.insert(users).values(["Caller", "Manager", "Member"].map(name => ({ id: crypto.randomUUID(), name,
      email: `${crypto.randomUUID()}@example.test`, emailVerified: false }))).returning();
    const [host, manager, member] = people;
    await harness.db.insert(profiles).values(people.map(person => ({ userId: person.id, displayName: person.name })));
    const [squad] = await harness.db.insert(squads).values({ name: "Clock FC", createdBy: host!.id,
      normalizedHandle: `clock-${crypto.randomUUID().slice(0, 8)}` }).returning();
    await harness.db.insert(squadMembers).values(people.map((person, index) => ({ userId: person.id, squadId: squad!.id,
      role: index === 0 ? "owner" as const : index === 1 ? "manager" as const : "member" as const })));
    const [venue] = await harness.db.insert(venues).values({ name: "Clock Park", area: "Campus", lat: 42.9, lng: -85.5 }).returning();
    const [match] = await harness.db.insert(matches).values({ slug: crypto.randomUUID(), hostId: host!.id,
      squadId: squad!.id, venueId: venue!.id, kickoffAt: KICKOFF, durationMin: 180, minPlayers: 1,
      status: "live", ratingsRevealAt: new Date("2026-10-19T15:00:00Z") }).returning();
    await harness.db.insert(matchPlayers).values({ matchId: match!.id, userId: host!.id,
      rsvp: "in", isVerified: true, attendance: "present", checkedInAt: KICKOFF });
    return { host: host!, manager: manager!, member: member!, match: match! };
  }
  function queue() {
    const byKey = new Map<string, { id: string; args: Parameters<QStashClient["publish"]>[0] }>();
    const cancelled = new Set<string>();
    const publish = vi.fn<QStashClient["publish"]>(async args => {
      const existing = byKey.get(args.deduplicationId);
      if (existing) return existing.id; // QStash still remembers cancelled deduplication ids.
      const job = { id: `job-${byKey.size + 1}`, args }; byKey.set(args.deduplicationId, job); return job.id;
    });
    const cancel = vi.fn(async (id: string) => { cancelled.add(id); });
    const client = { publish, cancel, createSchedule: vi.fn(), listSchedules: vi.fn() } as QStashClient;
    return { client, publish, cancel, active: () => [...byKey.values()].filter(job => !cancelled.has(job.id)) };
  }
  const stored = async (id: string) => (await harness.db.select().from(matches).where(eq(matches.id, id)))[0]!;

  it("lets another controller undo within five minutes, restores every clock job and survives end/undo/end retries", async () => {
    const w = await seed(); const q = queue();
    await scheduleMatchReminders(harness.db, q.client, { matchId: w.match.id, kickoffAt: KICKOFF, durationMin: 180 });
    await scheduleRatingReveal(harness.db, q.client, w.match.id);
    await endMatch(harness.db, q.client, { matchId: w.match.id, actorId: w.host.id });
    const ended = await createMatchService(harness.db).get(w.match.id, w.manager.id);
    expect(ended.endedBy).toMatchObject({ userId: w.host.id, displayName: "Caller", automatic: false });
    expect(ended.viewer.canUndoFullTime).toBe(true);
    expect(ended.fullTimeUndoUntil).toBe("2026-10-18T13:05:00.000Z");
    vi.setSystemTime(new Date("2026-10-18T13:04:00Z"));
    expect(await undoFullTime(harness.db, q.client, { matchId: w.match.id, actorId: w.manager.id })).toBe("undone");
    expect(await stored(w.match.id)).toMatchObject({ endedAt: null, status: "live", ratingsRevealAt: new Date("2026-10-19T07:00:00Z") });
    const activeTimes = q.active().map(job => job.args.notBefore.toISOString());
    expect(activeTimes).toEqual(expect.arrayContaining(["2026-10-18T15:20:00.000Z", "2026-10-18T18:20:00.000Z", "2026-10-19T07:00:00.000Z", "2026-10-19T03:00:00.000Z", "2026-10-18T14:45:00.000Z", "2026-10-18T15:00:00.000Z"]));
    expect(activeTimes).not.toContain("2026-10-18T13:20:00.000Z");
    expect(activeTimes).not.toContain("2026-10-18T16:20:00.000Z");
    const count = q.publish.mock.calls.length;
    expect(await undoFullTime(harness.db, q.client, { matchId: w.match.id, actorId: w.manager.id })).toBe("already_undone");
    expect(q.publish).toHaveBeenCalledTimes(count);
    const restored = await createMatchService(harness.db).get(w.match.id, w.manager.id);
    expect(restored.endedBy).toBeNull(); expect(restored.viewer.canEndMatch).toBe(true);
    vi.setSystemTime(new Date("2026-10-18T13:05:00Z"));
    await endMatch(harness.db, q.client, { matchId: w.match.id, actorId: w.manager.id });
    expect((await stored(w.match.id)).endedAt?.toISOString()).toBe("2026-10-18T13:05:00.000Z");
    expect(q.active().map(job => job.args.notBefore.toISOString())).toContain("2026-10-18T13:25:00.000Z");
    const followups = q.active().filter(job => job.args.destination.endsWith("rating-followup"));
    expect(followups).toHaveLength(1);
    expect(followups[0]!.args.notBefore.toISOString()).toBe("2026-10-18T16:25:00.000Z");
    const eventsWritten = await harness.db.select().from(events).where(and(eq(events.matchId, w.match.id), eq(events.kind, "match.full_time_undone")));
    expect(eventsWritten).toHaveLength(1);
  });

  it("refuses noncontrollers, exactly five minutes, the safety cap, and automatic closes", async () => {
    const w = await seed();
    await endMatch(harness.db, null, { matchId: w.match.id, actorId: w.host.id });
    await expect(undoFullTime(harness.db, null, { matchId: w.match.id, actorId: w.member.id })).rejects.toMatchObject({ code: "forbidden" });
    vi.setSystemTime(new Date("2026-10-18T13:05:00Z"));
    await expect(undoFullTime(harness.db, null, { matchId: w.match.id, actorId: w.manager.id })).rejects.toMatchObject({ code: "rsvp_closed" });
    expect((await createMatchService(harness.db).get(w.match.id, w.manager.id)).viewer.canUndoFullTime).toBe(false);
    await harness.db.update(matches).set({ endedAt: null, status: "live" }).where(eq(matches.id, w.match.id));
    vi.setSystemTime(new Date("2026-10-18T14:59:00Z"));
    await endMatch(harness.db, null, { matchId: w.match.id, actorId: w.host.id });
    vi.setSystemTime(new Date("2026-10-18T15:00:00Z"));
    await expect(undoFullTime(harness.db, null, { matchId: w.match.id, actorId: w.host.id })).rejects.toMatchObject({ code: "rsvp_closed" });
    await harness.db.update(matches).set({ endedAt: null, status: "completed" }).where(eq(matches.id, w.match.id));
    await endMatch(harness.db, null, { matchId: w.match.id, actorId: w.host.id, automatic: true });
    await expect(undoFullTime(harness.db, null, { matchId: w.match.id, actorId: w.host.id })).rejects.toMatchObject({ code: "rsvp_closed" });
    expect((await createMatchService(harness.db).get(w.match.id, w.host.id)).endedBy?.automatic).toBe(true);
  });

  it("rejects stale attendance deliveries after undo and stale scheduling after a newer whistle", async () => {
    const w = await seed(); const q = queue();
    await endMatch(harness.db, q.client, { matchId: w.match.id, actorId: w.host.id });
    const old = (await latestClockEvent(harness.db, w.match.id))!;
    vi.setSystemTime(new Date("2026-10-18T13:01:00Z"));
    await undoFullTime(harness.db, q.client, { matchId: w.match.id, actorId: w.host.id });
    await syncMatchClockJobs(harness.db, q.client, { matchId: w.match.id, clockEventId: old.id });
    expect(q.active().map(job => job.args.notBefore.toISOString())).not.toContain("2026-10-18T13:20:00.000Z");
    vi.setSystemTime(new Date("2026-10-18T13:21:00Z"));
    expect(await recordReminderDue(harness.db, { matchId: w.match.id, kind: "attendance_close", scheduledFor: "2026-10-18T13:20:00.000Z" })).toMatchObject({ disposition: "skipped", reason: "stale_schedule" });
  });

  it("recovers a publish failure by retrying the persisted undo without duplicating its event", async () => {
    const w = await seed(); const q = queue();
    await endMatch(harness.db, q.client, { matchId: w.match.id, actorId: w.host.id });
    vi.setSystemTime(new Date("2026-10-18T13:01:00Z"));
    const originalPublish = q.publish.getMockImplementation()!;
    q.publish.mockImplementationOnce(originalPublish).mockRejectedValueOnce(new Error("QStash temporarily unavailable"));
    await expect(undoFullTime(harness.db, q.client, { matchId: w.match.id, actorId: w.host.id })).rejects.toThrow("temporarily unavailable");
    expect((await stored(w.match.id)).endedAt).toBeNull();
    await undoFullTime(harness.db, q.client, { matchId: w.match.id, actorId: w.host.id });
    expect(q.active().map(job => job.args.notBefore.toISOString())).toContain("2026-10-18T15:20:00.000Z");
    expect(q.active().filter(job => job.args.notBefore.toISOString() === "2026-10-18T15:20:00.000Z")).toHaveLength(1);
    expect((await harness.db.select().from(events).where(and(eq(events.matchId, w.match.id), eq(events.kind, "match.full_time_undone"))))).toHaveLength(1);
  });

  it("orders end/undo/end actions even in the same millisecond", async () => {
    const w = await seed(); const q = queue();
    await endMatch(harness.db, q.client, { matchId: w.match.id, actorId: w.host.id });
    await undoFullTime(harness.db, q.client, { matchId: w.match.id, actorId: w.host.id });
    await endMatch(harness.db, q.client, { matchId: w.match.id, actorId: w.manager.id });
    expect((await latestClockEvent(harness.db, w.match.id))?.kind).toBe("match.ended");
    expect((await createMatchService(harness.db).get(w.match.id, w.manager.id)).endedBy?.displayName).toBe("Manager");
    expect(q.active().filter(job => job.args.notBefore.toISOString() === "2026-10-18T13:20:00.000Z")).toHaveLength(1);
  });

  it("restores the future check-in nudge and refuses undo after cancellation or reveal", async () => {
    const w = await seed(); const q = queue();
    vi.setSystemTime(new Date("2026-10-18T12:01:00Z"));
    await scheduleMatchReminders(harness.db, q.client, { matchId: w.match.id, kickoffAt: KICKOFF, durationMin: 180 });
    await endMatch(harness.db, q.client, { matchId: w.match.id, actorId: w.host.id });
    expect(q.active().map(job => job.args.notBefore.toISOString())).not.toContain("2026-10-18T12:10:00.000Z");
    vi.setSystemTime(new Date("2026-10-18T12:02:00Z"));
    await undoFullTime(harness.db, q.client, { matchId: w.match.id, actorId: w.host.id });
    expect(q.active().map(job => job.args.notBefore.toISOString())).toContain("2026-10-18T12:10:00.000Z");
    vi.setSystemTime(new Date("2026-10-18T12:03:00Z"));
    await endMatch(harness.db, null, { matchId: w.match.id, actorId: w.host.id });
    await harness.db.update(matches).set({ cancelledAt: new Date(), status: "cancelled" }).where(eq(matches.id, w.match.id));
    await expect(undoFullTime(harness.db, null, { matchId: w.match.id, actorId: w.host.id })).rejects.toMatchObject({ code: "rsvp_closed" });
    await harness.db.update(matches).set({ cancelledAt: null, status: "settled", ratingsRevealedAt: new Date() }).where(eq(matches.id, w.match.id));
    await expect(undoFullTime(harness.db, null, { matchId: w.match.id, actorId: w.host.id })).rejects.toMatchObject({ code: "rsvp_closed" });
  });
});
