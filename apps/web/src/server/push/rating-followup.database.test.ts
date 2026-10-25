import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { accounts, events, matchPlayers, matches, profiles, pushTokens, ratings, squadMembers, squads, users, venues } from "@campus-ball/db";
import { and, eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { notifyRatingPrompt } from "./rating-prompts";
import type { ApnsSender } from "./apns";
import { scheduleRatingFollowup, scheduleRatingReveal } from "../qstash/service";
import { syncMatchClockJobs } from "../qstash/match-clock";
import type { QStashClient } from "../qstash/client";

const NOW = new Date("2026-10-24T18:00:00Z");
const HOUR = 3_600_000;
const at = (hours: number) => new Date(NOW.getTime() + hours * HOUR);

describe("rating follow-up against PostgreSQL", () => {
  let harness: TestDatabase;
  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
    vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(NOW);
    vi.stubEnv("QSTASH_CALLBACK_BASE_URL", "https://ball.example");
  });
  afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); vi.unstubAllEnvs(); });
  afterAll(async () => { await harness?.close(); });

  async function seed() {
    const people = await harness.db.insert(users).values(Array.from({ length: 11 }, (_, i) => ({
      id: crypto.randomUUID(), name: `Player ${i}`, email: `${crypto.randomUUID()}@example.test`, emailVerified: false,
    }))).returning();
    await harness.db.insert(accounts).values(people.map(p => ({ id: crypto.randomUUID(), userId: p.id,
      accountId: p.id, providerId: "google" })));
    await harness.db.insert(profiles).values(people.map(p => ({ userId: p.id, displayName: p.name })));
    const [squad] = await harness.db.insert(squads).values({ name: "Followup FC", timezone: "UTC",
      normalizedHandle: `followup-${crypto.randomUUID()}`, createdBy: people[0]!.id }).returning();
    await harness.db.insert(squadMembers).values(people.map(p => ({ squadId: squad!.id, userId: p.id })));
    const [venue] = await harness.db.insert(venues).values({ name: "Field", area: "Campus", lat: 42, lng: -85 }).returning();
    const end = new Date(NOW.getTime() - 20 * 60_000);
    const kickoff = new Date(end.getTime() - 90 * 60_000);
    const [match] = await harness.db.insert(matches).values({ title: "Saturday ball", slug: crypto.randomUUID(),
      squadId: squad!.id, hostId: people[0]!.id, venueId: venue!.id, status: "completed", minPlayers: 2,
      kickoffAt: kickoff, durationMin: 90, endedAt: end, lockedAt: kickoff, ratingsRevealAt: new Date(end.getTime() + 16 * HOUR) }).returning();
    await harness.db.insert(matchPlayers).values(people.map(p => ({ matchId: match!.id, userId: p.id,
      squadId: squad!.id, rsvp: "in" as const, checkedInAt: kickoff, attendance: "present" as const })));
    await harness.db.insert(pushTokens).values(people.map(p => ({ userId: p.id, token: p.id, platform: "ios" as const })));
    await harness.db.insert(events).values({ matchId: match!.id, kind: "attendance.close.adjudicated" });
    return { match: match!, squad: squad!, people };
  }
  const prompt = (id: string, now = at(3), sender: ApnsSender | null = null) =>
    notifyRatingPrompt(harness.db, sender, id, "rate_followup", now);
  function queue() {
    const accepted = new Map<string, string>();
    const publish = vi.fn<QStashClient["publish"]>(async args => {
      const id = accepted.get(args.deduplicationId) ?? `job-${accepted.size + 1}`;
      accepted.set(args.deduplicationId, id); return id;
    });
    const cancel = vi.fn<QStashClient["cancel"]>().mockResolvedValue();
    return { publish, cancel, accepted, client: { publish, cancel } as unknown as QStashClient };
  }
  async function windowChange(id: string, reveal: Date) {
    await harness.db.update(matches).set({ ratingsRevealAt: reveal }).where(eq(matches.id, id));
    const [event] = await harness.db.insert(events).values({ matchId: id, kind: "rating.window.changed",
      payload: { newAt: reveal.toISOString() } }).returning();
    return event!.id;
  }

  it("reaches only played active unsubmitted accounts with Results enabled, once per kind", async () => {
    const f = await seed();
    const ids = f.people.map(p => p.id);
    await harness.db.update(matchPlayers).set({ attendance: "late" }).where(eq(matchPlayers.userId, ids[1]!));
    await harness.db.update(profiles).set({ resultsNotificationsEnabled: false }).where(eq(profiles.userId, ids[2]!));
    await harness.db.update(profiles).set({ matchNotificationsEnabled: false }).where(eq(profiles.userId, ids[3]!));
    await harness.db.insert(ratings).values({ matchId: f.match.id, raterId: ids[4]!, rateeId: ids[0]!, overall: 80 });
    await harness.db.update(matchPlayers).set({ attendance: "no_show" }).where(eq(matchPlayers.userId, ids[5]!));
    await harness.db.update(profiles).set({ suspendedAt: NOW }).where(eq(profiles.userId, ids[6]!));
    await harness.db.delete(squadMembers).where(eq(squadMembers.userId, ids[7]!));
    await harness.db.delete(accounts).where(eq(accounts.userId, ids[8]!));
    await harness.db.update(matches).set({ organizerUserId: ids[9]! }).where(eq(matches.id, f.match.id));
    await harness.db.update(matchPlayers).set({ attendance: "unknown", checkedInAt: null }).where(eq(matchPlayers.userId, ids[10]!));
    await harness.db.insert(matchPlayers).values({ matchId: f.match.id, guestName: "Guest", source: "host_added", rsvp: "in", attendance: "present" });
    const sender = vi.fn<ApnsSender>(async tokens => tokens.map(token => ({ token, status: 200, outcome: "delivered" as const })));
    expect(await notifyRatingPrompt(harness.db, sender, f.match.id, "rate_now", NOW)).toEqual({ claimed: 2 });
    sender.mockClear();
    expect(await prompt(f.match.id, at(3), sender)).toEqual({ claimed: 2 });
    expect(await prompt(f.match.id, at(3), sender)).toEqual({ claimed: 0 });
    expect(new Set(sender.mock.calls.flatMap(([tokens]) => tokens))).toEqual(new Set(ids.slice(0, 2)));
    expect(sender).toHaveBeenCalledTimes(2);
    expect(sender.mock.calls[0]![1]).toMatchObject({ title: "Still time to rate", url: `/rate/${f.match.id}`, mode: "playing" });
    expect(sender.mock.calls[0]![1].body).toBe("Rate the players from Saturday ball before ratings reveal at 9:40 AM.");
    // The existing late reminder has its own claim and retains its audience/copy.
    expect(await notifyRatingPrompt(harness.db, sender, f.match.id, "rate_reminder", at(12))).toEqual({ claimed: 2 });
    expect(sender.mock.calls[2]![1].title).toBe("Your teammates are waiting");
  });

  it.each(["early", "unclosed", "revealed", "cancelled", "cancelled-status", "closed", "near-reminder", "short-window", "no-window", "suspended-squad"])
    ("does not claim for %s", async state => {
      const f = await seed(); let now = at(3);
      if (state === "early") now = new Date(at(3).getTime() - 1);
      if (state === "unclosed") await harness.db.delete(events).where(eq(events.matchId, f.match.id));
      if (state === "revealed") await harness.db.update(matches).set({ ratingsRevealedAt: NOW }).where(eq(matches.id, f.match.id));
      if (state === "cancelled") await harness.db.update(matches).set({ cancelledAt: NOW }).where(eq(matches.id, f.match.id));
      if (state === "cancelled-status") await harness.db.update(matches).set({ status: "cancelled" }).where(eq(matches.id, f.match.id));
      if (state === "closed") now = f.match.ratingsRevealAt!;
      if (state === "near-reminder") now = new Date(f.match.ratingsRevealAt!.getTime() - 5 * HOUR);
      if (state === "short-window") await harness.db.update(matches).set({ ratingsRevealAt: at(8) }).where(eq(matches.id, f.match.id));
      if (state === "no-window") await harness.db.update(matches).set({ ratingsRevealAt: null }).where(eq(matches.id, f.match.id));
      if (state === "suspended-squad") await harness.db.update(squads).set({ suspendedAt: NOW }).where(eq(squads.id, f.squad.id));
      expect(await prompt(f.match.id, now)).toEqual({ claimed: 0 });
      expect(await harness.db.select().from(events).where(eq(events.kind, "notification.rate_followup.delivery"))).toEqual([]);
    });

  it.each(["window", "submission"])("rechecks %s after claiming, before transport", async state => {
    const f = await seed();
    const transaction = harness.db.transaction.bind(harness.db);
    vi.spyOn(harness.db, "transaction").mockImplementationOnce(async (...args) => {
      const result = await transaction(...args);
      if (state === "window") await harness.db.update(matches).set({ ratingsRevealAt: at(7) }).where(eq(matches.id, f.match.id));
      else await harness.db.insert(ratings).values(f.people.map((person, index) => ({
        matchId: f.match.id, raterId: person.id, rateeId: f.people[(index + 1) % f.people.length]!.id, overall: 80,
      })));
      return result;
    });
    const sender = vi.fn<ApnsSender>();
    expect(await prompt(f.match.id, at(3), sender)).toEqual({ claimed: 11 });
    expect(sender).not.toHaveBeenCalled();
    const claims = await harness.db.select().from(events).where(eq(events.kind, "notification.rate_followup.delivery"));
    expect(claims).toHaveLength(11);
    expect(claims.every(row => (row.payload as { status: string }).status === "skipped")).toBe(true);
  });

  it("schedules beside reveal/reminder at close plus three hours, reuses the job on retry", async () => {
    const f = await seed(); const q = queue();
    expect(await scheduleRatingReveal(harness.db, q.client, f.match.id)).toBe("scheduled");
    expect(await scheduleRatingReveal(harness.db, q.client, f.match.id)).toBe("already_scheduled");
    expect(q.publish.mock.calls.map(([job]) => [job.destination.split("/").at(-1), job.notBefore])).toEqual([
      ["rating-reveal", f.match.ratingsRevealAt], ["rating-reminder", new Date(f.match.ratingsRevealAt!.getTime() - 4 * HOUR)],
      ["rating-followup", at(3)],
    ]);
    expect(q.publish.mock.calls[2]![0]).toMatchObject({ body: JSON.stringify({ matchId: f.match.id }),
      deduplicationId: `${f.match.id}_rating_followup_${at(3).getTime()}` });
  });

  it("recovers a publish accepted before a lost response using the same deduplication id", async () => {
    const f = await seed(); const q = queue(); const accept = q.publish.getMockImplementation()!;
    q.publish.mockImplementationOnce(async args => { await accept(args); throw new Error("lost response"); });
    await expect(scheduleRatingFollowup(harness.db, q.client, f.match.id)).rejects.toThrow("lost response");
    expect(await scheduleRatingFollowup(harness.db, q.client, f.match.id)).toBe("scheduled");
    expect(await scheduleRatingFollowup(harness.db, q.client, f.match.id)).toBe("already_scheduled");
    expect(q.accepted.size).toBe(1);
    expect(q.publish.mock.calls[0]![0].deduplicationId).toBe(q.publish.mock.calls[1]![0].deduplicationId);
  });

  it("uses a fresh deterministic queue identity after cancellation at the same time", async () => {
    const f = await seed(); const q = queue();
    await scheduleRatingFollowup(harness.db, q.client, f.match.id);
    await q.cancel("job-1");
    await harness.db.insert(events).values({ matchId: f.match.id, kind: "qstash.cancelled", payload: { messageId: "job-1" } });
    expect(await scheduleRatingFollowup(harness.db, q.client, f.match.id)).toBe("scheduled");
    expect(await scheduleRatingFollowup(harness.db, q.client, f.match.id)).toBe("already_scheduled");
    expect(q.accepted.size).toBe(2);
    expect(q.publish.mock.calls[1]![0].deduplicationId).not.toBe(q.publish.mock.calls[0]![0].deduplicationId);
  });

  it("preserves legacy attendance close at scheduled end instead of adding grace twice", async () => {
    const f = await seed(); const q = queue();
    await harness.db.insert(events).values({ matchId: f.match.id, kind: "qstash.scheduled", payload: {
      kind: "attendance_close", messageId: "legacy-close", notBefore: f.match.endedAt!.toISOString() } });
    expect(await scheduleRatingFollowup(harness.db, q.client, f.match.id)).toBe("scheduled");
    const due = new Date(f.match.endedAt!.getTime() + 3 * HOUR);
    expect(q.publish.mock.calls[0]![0].notBefore).toEqual(due);
    expect(await prompt(f.match.id, new Date(due.getTime() - 1))).toEqual({ claimed: 0 });
    expect(await prompt(f.match.id, due)).toEqual({ claimed: 11 });
  });

  it.each(["past", "near-reminder", "revealed", "cancelled", "no-window"])("does not schedule %s follow-ups", async state => {
    const f = await seed(); const q = queue();
    if (state === "near-reminder") await harness.db.update(matches).set({ ratingsRevealAt: at(8) }).where(eq(matches.id, f.match.id));
    if (state === "revealed") await harness.db.update(matches).set({ ratingsRevealedAt: NOW }).where(eq(matches.id, f.match.id));
    if (state === "cancelled") await harness.db.update(matches).set({ cancelledAt: NOW }).where(eq(matches.id, f.match.id));
    if (state === "no-window") await harness.db.update(matches).set({ ratingsRevealAt: null }).where(eq(matches.id, f.match.id));
    expect(await scheduleRatingFollowup(harness.db, q.client, f.match.id, state === "past" ? at(3) : NOW)).toBe("skipped");
    expect(q.publish).not.toHaveBeenCalled();
  });

  it("reschedules on window changes and cancels only stale follow-up jobs", async () => {
    const f = await seed(); const q = queue();
    expect(await scheduleRatingFollowup(harness.db, q.client, f.match.id)).toBe("scheduled");
    const first = q.publish.mock.results[0]!; expect(await first.value).toBe("job-1");
    const safe = await windowChange(f.match.id, at(18));
    await syncMatchClockJobs(harness.db, q.client, { matchId: f.match.id, clockEventId: safe, now: NOW, ratingWindowOnly: true });
    // Same attendance clock means reuse, not an additional follow-up.
    expect(q.publish.mock.calls.filter(([args]) => args.destination.endsWith("rating-followup"))).toHaveLength(1);
    expect(q.cancel).not.toHaveBeenCalled();
    expect(await scheduleRatingFollowup(harness.db, q.client, f.match.id)).toBe("already_scheduled");
    const short = await windowChange(f.match.id, at(8));
    await syncMatchClockJobs(harness.db, q.client, { matchId: f.match.id, clockEventId: short, now: NOW, ratingWindowOnly: true });
    expect(q.cancel).toHaveBeenCalledExactlyOnceWith("job-1");
    expect(await prompt(f.match.id)).toEqual({ claimed: 0 });
    const later = await windowChange(f.match.id, at(20));
    await syncMatchClockJobs(harness.db, q.client, { matchId: f.match.id, clockEventId: later, now: NOW, ratingWindowOnly: true });
    expect(q.publish.mock.calls.filter(([args]) => args.destination.endsWith("rating-followup"))).toHaveLength(2);
    expect(await scheduleRatingFollowup(harness.db, q.client, f.match.id)).toBe("already_scheduled");
  });
});
