import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { events, matches, squads, users, venues } from "@campus-ball/db";
import { eq } from "drizzle-orm";
import { reminderTimes } from "@campus-ball/shared/reminders";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { QStashClient } from "./client";
import { cancelMatch, cancelScheduledMatchReminders, recordReminderDue } from "./service";

/**
 * `recordReminderDue` against a real database.
 *
 * **This is the first test in `apps/web/src/server` to run against real SQL**, and this
 * function is why the harness was worth building: its whole job is to distinguish a first
 * delivery from a retry, it does so through a row it reads and writes inside one
 * transaction, and no fake `Db` can tell you whether that actually holds. The previous
 * coverage tested `reminderDisposition`, a pure function beside it, which was never where
 * the risk was.
 */
describe("recordReminderDue against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => {
    await harness?.close();
  });

  /** A published match with nobody in it: `deriveStatus` calls that `filling`. */
  async function seedFillingMatch(): Promise<string> {
    const [host] = await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name: "Host",
      email: `host-${crypto.randomUUID()}@example.com`,
      emailVerified: false,
    }).returning();
    const [squad] = await harness.db.insert(squads).values({
      name: "Calvin Ballers",
      normalizedHandle: `calvin-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: host!.id,
    }).returning();
    const [venue] = await harness.db.insert(venues).values({
      name: "Phi Chi Field", area: "Calvin University", lat: 42.93, lng: -85.58,
    }).returning();
    const [match] = await harness.db.insert(matches).values({
      slug: crypto.randomUUID().slice(0, 12),
      squadId: squad!.id,
      hostId: host!.id,
      venueId: venue!.id,
      // Comfortably ahead, so the match is neither live nor over while the test runs.
      kickoffAt: new Date(Date.now() + 6 * 60 * 60 * 1000),
      durationMin: 90,
      minPlayers: 10,
      status: "filling",
    }).returning();
    return match!.id;
  }

  it("records the first delivery as due", async () => {
    const matchId = await seedFillingMatch();

    await expect(recordReminderDue(harness.db, { matchId, kind: "reconfirm_2h" }))
      .resolves.toMatchObject({ disposition: "due", status: "filling" });
  });

  it("does not claim a new attendance job early during grace", async () => {
    const matchId = await seedFillingMatch();
    const kickoff = new Date(Date.now() - 109 * 60_000);
    const close = new Date(kickoff.getTime() + 110 * 60_000);
    await harness.db.update(matches).set({ kickoffAt: kickoff }).where(eq(matches.id, matchId));
    await expect(recordReminderDue(harness.db, { matchId, kind: "attendance_close",
      scheduledFor: close.toISOString() })).rejects.toMatchObject({ code: "rsvp_closed" });
    expect((await harness.db.select().from(events).where(eq(events.matchId, matchId)))
      .some(event => event.kind === "reminder.attendance_close.due")).toBe(false);
  });

  it("accepts the recorded legacy schedule once and rejects it after kickoff moves", async () => {
    const matchId = await seedFillingMatch();
    const kickoff = new Date(Date.now() - 2 * 60 * 60_000);
    const end = new Date(kickoff.getTime() + 90 * 60_000);
    await harness.db.update(matches).set({ kickoffAt: kickoff }).where(eq(matches.id, matchId));
    await harness.db.insert(events).values({ matchId, kind: "qstash.scheduled",
      payload: { kind: "attendance_close", messageId: "legacy", notBefore: end.toISOString() } });
    const reminder = { matchId, kind: "attendance_close" as const, scheduledFor: end.toISOString() };
    await expect(recordReminderDue(harness.db, reminder)).resolves.toMatchObject({ disposition: "due" });
    await expect(recordReminderDue(harness.db, reminder)).resolves.toMatchObject({ disposition: "duplicate" });

    const otherId = await seedFillingMatch();
    await harness.db.insert(events).values({ matchId: otherId, kind: "qstash.scheduled",
      payload: { kind: "attendance_close", messageId: "stale-legacy", notBefore: end.toISOString() } });
    await expect(recordReminderDue(harness.db, { ...reminder, matchId: otherId }))
      .resolves.toMatchObject({ disposition: "skipped", reason: "stale_schedule" });
  });

  /**
   * The one that matters. QStash publishes with `Upstash-Retries: 3`, so this is not a
   * hypothetical: a webhook that times out after committing is redelivered with the same
   * body, and before this split both deliveries answered `"due"`.
   */
  it("calls a redelivery a duplicate rather than a second occasion", async () => {
    const matchId = await seedFillingMatch();

    const first = await recordReminderDue(harness.db, { matchId, kind: "reconfirm_2h" });
    const retry = await recordReminderDue(harness.db, { matchId, kind: "reconfirm_2h" });
    const thirdAttempt = await recordReminderDue(harness.db, { matchId, kind: "reconfirm_2h" });

    expect(first.disposition).toBe("due");
    expect(retry.disposition).toBe("duplicate");
    expect(thirdAttempt.disposition).toBe("duplicate");
  });

  it("deduplicates each unanswered nudge independently", async () => {
    const matchId = await seedFillingMatch();

    await expect(recordReminderDue(harness.db, { matchId, kind: "no_answer_5h" }))
      .resolves.toMatchObject({ disposition: "due" });
    await expect(recordReminderDue(harness.db, { matchId, kind: "no_answer_5h" }))
      .resolves.toMatchObject({ disposition: "duplicate" });
    await expect(recordReminderDue(harness.db, { matchId, kind: "no_answer_short_2h" }))
      .resolves.toMatchObject({ disposition: "due" });
  });

  it("keeps each reminder kind independent, so one firing does not silence another", async () => {
    const matchId = await seedFillingMatch();

    await recordReminderDue(harness.db, { matchId, kind: "reconfirm_2h" });

    // `final_20m` has its own event kind. Sharing one would mean the 2h reminder suppressed
    // the 20m one — a match going quiet exactly when it matters most.
    await expect(recordReminderDue(harness.db, { matchId, kind: "final_20m" }))
      .resolves.toMatchObject({ disposition: "due" });
  });

  it("keeps two matches independent", async () => {
    const first = await seedFillingMatch();
    const second = await seedFillingMatch();

    await recordReminderDue(harness.db, { matchId: first, kind: "reconfirm_2h" });

    await expect(recordReminderDue(harness.db, { matchId: second, kind: "reconfirm_2h" }))
      .resolves.toMatchObject({ disposition: "due" });
  });

  /**
   * `attendance_close` on a match that has not finished is a skip, and a retry of a skip
   * stays a skip — there is nothing to do either time. Asserted so the three-way return is
   * pinned at all three values rather than two.
   */
  it("records a skip, and repeats it as a skip rather than a duplicate", async () => {
    const matchId = await seedFillingMatch();

    const first = await recordReminderDue(harness.db, { matchId, kind: "attendance_close" });
    const retry = await recordReminderDue(harness.db, { matchId, kind: "attendance_close" });

    expect(first.disposition).toBe("skipped");
    expect(retry.disposition).toBe("skipped");
  });

  it("silences a stale schedule without suppressing the current schedule", async () => {
    const matchId = await seedFillingMatch();
    const [match] = await harness.db.select({
      kickoffAt: matches.kickoffAt,
      durationMin: matches.durationMin,
    }).from(matches).where(eq(matches.id, matchId));
    if (!match) throw new Error("Missing match fixture");
    const current = reminderTimes(match.kickoffAt, match.durationMin).final_20m.toISOString();
    const stale = new Date(new Date(current).getTime() - 60_000).toISOString();

    await expect(recordReminderDue(harness.db, {
      matchId, kind: "final_20m", scheduledFor: stale,
    })).resolves.toMatchObject({ disposition: "skipped", reason: "stale_schedule" });
    await expect(recordReminderDue(harness.db, {
      matchId, kind: "final_20m", scheduledFor: current,
    })).resolves.toMatchObject({ disposition: "due", status: "filling" });

    const recorded = await harness.db.select({ kind: events.kind, payload: events.payload })
      .from(events).where(eq(events.matchId, matchId));
    expect(recorded).toEqual(expect.arrayContaining([
      expect.objectContaining({
        kind: "reminder.final_20m.skipped",
        payload: expect.objectContaining({ scheduledFor: stale, reason: "stale_schedule" }),
      }),
      expect.objectContaining({
        kind: "reminder.final_20m.due",
        payload: expect.objectContaining({ scheduledFor: current, status: "filling" }),
      }),
    ]));
  });

  it("uses the persisted late-call timestamp rather than reconstructing it from database time", async () => {
    const matchId = await seedFillingMatch();
    const scheduledFor = new Date(Date.now() + 45 * 60_000).toISOString();
    await harness.db.insert(events).values({
      kind: "qstash.scheduled",
      matchId,
      payload: { kind: "no_answer_5h", messageId: "late-call", notBefore: scheduledFor },
    });

    await expect(recordReminderDue(harness.db, {
      matchId, kind: "no_answer_5h", scheduledFor,
    })).resolves.toMatchObject({ disposition: "due" });
  });

  it("records but never releases a cancelled match reminder", async () => {
    const matchId = await seedFillingMatch();
    await harness.db.update(matches)
      .set({ status: "cancelled", cancelledAt: new Date() })
      .where(eq(matches.id, matchId));

    await expect(recordReminderDue(harness.db, { matchId, kind: "final_20m" }))
      .resolves.toMatchObject({ disposition: "skipped", status: "cancelled", reason: "status" });
  });

  it("serializes concurrent cleanup and records each cancellation once", async () => {
    const matchId = await seedFillingMatch();
    await harness.db.insert(events).values([
      { kind: "qstash.scheduled", matchId, payload: { messageId: "message-1" } },
      { kind: "qstash.scheduled", matchId, payload: { messageId: "message-2" } },
    ]);
    const cancel = vi.fn(async () => undefined);
    const client = {
      cancel,
      publish: vi.fn(async () => "unused-message"),
      createSchedule: vi.fn(async () => "unused-schedule"),
      listSchedules: vi.fn(async () => []),
    };

    await Promise.all([
      cancelScheduledMatchReminders(harness.db, client, matchId),
      cancelScheduledMatchReminders(harness.db, client, matchId),
    ]);

    expect(cancel).toHaveBeenCalledTimes(2);
    expect(cancel).toHaveBeenCalledWith("message-1");
    expect(cancel).toHaveBeenCalledWith("message-2");
    const recorded = await harness.db.select({ kind: events.kind, payload: events.payload })
      .from(events);
    expect(recorded.filter((row) => row.kind === "qstash.cancelled")).toEqual([
      expect.objectContaining({ payload: { messageId: "message-1" } }),
      expect.objectContaining({ payload: { messageId: "message-2" } }),
    ]);
  });

  it("does not report failure after direct cancellation commits when cleanup throws", async () => {
    const matchId = await seedFillingMatch();
    const [match] = await harness.db.select({ hostId: matches.hostId }).from(matches);
    if (!match) throw new Error("Missing match fixture");
    const brokenClient: QStashClient = {
      publish: async () => "unused-message",
      createSchedule: async () => "unused-schedule",
      listSchedules: async () => [],
      cancel: async () => {
        throw new Error("cleanup database path failed");
      },
    };

    await expect(cancelMatch(harness.db, brokenClient, { matchId, hostId: match.hostId }))
      .resolves.toBeUndefined();
    const [cancelled] = await harness.db.select({ cancelledAt: matches.cancelledAt }).from(matches)
      .where(eq(matches.id, matchId));
    expect(cancelled?.cancelledAt).toBeInstanceOf(Date);
  });
});
