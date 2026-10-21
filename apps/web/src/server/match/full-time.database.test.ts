import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { events, matchPlayers, matches, profiles, pushTokens, squads, users, venues } from "@campus-ball/db";
import { and, eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { endMatch } from "./full-time";
import { adjudicateNoShows } from "./attendance";
import { checkIn } from "./check-in";
import { loadMatchForUpdate } from "./repository";
import { deriveStatus, matchEndsAt } from "./state";
import { handleFullTimeJob, publishFullTimeJobs } from "../qstash/full-time";
import * as pushRuntime from "../push/runtime";
import { scheduleMatchReminders } from "../qstash/service";
import type { QStashClient } from "../qstash/client";
import { adoptOpenEndedMatches } from './open-ended-rollout';

import { RATING_WINDOW_MS } from '@campus-ball/shared';

describe("full time against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => {
    await harness?.close();
  });

  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  async function seed() {
    const [host, stranger] = await harness.db.insert(users).values([
      { id: crypto.randomUUID(), name: "Caller", email: `${crypto.randomUUID()}@example.com`, emailVerified: false },
      { id: crypto.randomUUID(), name: "Stranger", email: `${crypto.randomUUID()}@example.com`, emailVerified: false },
    ]).returning();
    const [squad] = await harness.db.insert(squads).values({
      name: "Full Time FC",
      normalizedHandle: `full-time-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: host!.id,
    }).returning();
    const [venue] = await harness.db.insert(venues).values({
      name: "Whistle Park", area: "Grand Rapids", lat: 42.96, lng: -85.67,
    }).returning();
    const kickoffAt = new Date("2026-10-14T20:00:00.000Z");
    const [match] = await harness.db.insert(matches).values({
      slug: crypto.randomUUID().slice(0, 12),
      squadId: squad!.id,
      hostId: host!.id,
      venueId: venue!.id,
      kickoffAt,
      durationMin: 90,
      minPlayers: 1,
      status: "locked",
      lockedAt: new Date(kickoffAt.getTime() - 60_000),
      ratingsRevealAt: new Date(kickoffAt.getTime() + 90 * 60_000 + RATING_WINDOW_MS),
    }).returning();
    const playerRows = await harness.db.insert(matchPlayers).values([
      { matchId: match!.id, userId: host!.id, rsvp: "in", source: "app", isVerified: true },
      { matchId: match!.id, userId: stranger!.id, rsvp: "in", source: "app", isVerified: true },
    ]).returning({ id: matchPlayers.id });
    await harness.db.insert(events).values({
      kind: "match.locked",
      matchId: match!.id,
      createdAt: match!.lockedAt!,
      payload: { confirmedPlayerIds: playerRows.map((player) => player.id) },
    });
    return { host: host!, stranger: stranger!, match: match! };
  }

  it("stays live past a legacy 90-minute length, then persists the cap end once even on a delayed retry", async () => {
    const { match } = await seed();
    await harness.db.update(matches).set({ durationMin: 180 }).where(eq(matches.id, match.id));
    const loaded = await harness.db.transaction(tx => loadMatchForUpdate(tx, match.id));
    expect(deriveStatus(loaded.facts, loaded.players, loaded.roles, new Date("2026-10-14T22:00:00Z"))).toBe("live");
    const job = { matchId: match.id, kind: "automatic_full_time" as const, scheduledFor: "2026-10-14T23:00:00.000Z" };
    await expect(handleFullTimeJob(harness.db, null, job, new Date("2026-10-14T22:59:59Z"))).rejects.toMatchObject({ code: "rsvp_closed" });
    await handleFullTimeJob(harness.db, null, job, new Date("2026-10-14T23:05:00Z"));
    await handleFullTimeJob(harness.db, null, job, new Date("2026-10-14T23:06:00Z"));
    const [stored] = await harness.db.select().from(matches).where(eq(matches.id, match.id));
    expect(stored?.endedAt?.toISOString()).toBe(job.scheduledFor);
    expect(stored?.ratingsRevealAt?.toISOString()).toBe("2026-10-15T15:00:00.000Z");
    const ended = await harness.db.select().from(events).where(and(eq(events.matchId, match.id), eq(events.kind, "match.ended")));
    expect(ended).toHaveLength(1);
    expect(ended[0]?.userId).toBeNull();
  });

  it("warns only the host once before the cap and skips the warning after manual full time", async () => {
    const { host, match } = await seed();
    await harness.db.update(matches).set({ durationMin: 180 }).where(eq(matches.id, match.id));
    await harness.db.insert(profiles).values({ userId: host.id, displayName: 'Caller' });
    await harness.db.insert(pushTokens).values({ userId: host.id, token: 'host-warning-token', platform: 'ios' });
    const send = vi.fn(async (tokens: readonly string[]) => tokens.map(token => ({ token, status: 200, outcome: 'delivered' as const })));
    vi.spyOn(pushRuntime, 'bestEffortApnsSender').mockReturnValue(send);
    const warning = { matchId: match.id, kind: 'full_time_nudge' as const, scheduledFor: '2026-10-14T22:45:00.000Z' };
    await handleFullTimeJob(harness.db, null, warning, new Date(warning.scheduledFor));
    await handleFullTimeJob(harness.db, null, warning, new Date(warning.scheduledFor));
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]?.[0]).toEqual(['host-warning-token']);
    await endMatch(harness.db, null, { matchId: match.id, actorId: host.id, now: new Date('2026-10-14T22:50:00Z') });
    await handleFullTimeJob(harness.db, null, warning, new Date('2026-10-14T22:51:00Z'));
    const cap = { ...warning, kind: 'automatic_full_time' as const, scheduledFor: '2026-10-14T23:00:00.000Z' };
    await handleFullTimeJob(harness.db, null, cap, new Date(cap.scheduledFor));
    expect(send).toHaveBeenCalledTimes(1);
    const [stored] = await harness.db.select().from(matches).where(eq(matches.id, match.id));
    expect(stored?.endedAt?.toISOString()).toBe('2026-10-14T22:50:00.000Z');
  });

  it("schedules both cap jobs and compensates every published reminder if a cap job fails", async () => {
    vi.stubEnv('BETTER_AUTH_URL', 'https://ball.example');
    const { match } = await seed();
    let sequence = 0;
    const publish = vi.fn<QStashClient['publish']>(async () => `job-${++sequence}`);
    const cancel = vi.fn(async () => undefined);
    const client = { publish, cancel } as unknown as QStashClient;
    await publishFullTimeJobs(client, { matchId: match.id, kickoffAt: match.kickoffAt });
    expect(publish.mock.calls.map(call => call[0].notBefore.toISOString()))
      .toEqual(['2026-10-14T22:45:00.000Z', '2026-10-14T23:00:00.000Z']);
    publish.mockClear();
    publish.mockImplementation(async () => {
      if (publish.mock.calls.length === 8) throw new Error('cap scheduling failed');
      return `scheduled-${publish.mock.calls.length}`;
    });
    await expect(scheduleMatchReminders(harness.db, client, {
      matchId: match.id, kickoffAt: match.kickoffAt, durationMin: 180,
      now: new Date('2026-10-14T10:00:00Z'),
    })).rejects.toThrow('cap scheduling failed');
    expect(cancel).toHaveBeenCalledTimes(7);
  });

  it('previews and upgrades existing live timing once, preserves history and retries interrupted scheduling', async () => {
    vi.stubEnv('BETTER_AUTH_URL', 'https://ball.example');
    const { match } = await seed();
    const now = new Date('2026-10-14T22:00:00Z');
    expect(await adoptOpenEndedMatches(harness.db, null, false, now)).toEqual([
      { id: match.id, previousDurationMin: 90, status: 'preview' },
    ]);
    const [untouched] = await harness.db.select().from(matches).where(eq(matches.id, match.id));
    expect(untouched?.durationMin).toBe(90);
    const publish = vi.fn<QStashClient['publish']>().mockRejectedValueOnce(new Error('rollout interrupted'))
      .mockImplementation(async () => `rollout-${publish.mock.calls.length}`);
    const client = { publish, cancel: vi.fn(async () => undefined) } as unknown as QStashClient;
    await expect(adoptOpenEndedMatches(harness.db, client, true, now)).rejects.toThrow('rollout interrupted');
    const retryAt = new Date('2026-10-14T23:05:00Z');
    expect(await adoptOpenEndedMatches(harness.db, null, false, retryAt)).toHaveLength(1);
    expect(await adoptOpenEndedMatches(harness.db, client, true, retryAt)).toHaveLength(1);
    expect(await adoptOpenEndedMatches(harness.db, client, true, now)).toEqual([]);
    const [updated] = await harness.db.select().from(matches).where(eq(matches.id, match.id));
    expect(updated?.durationMin).toBe(180);
    expect(updated?.ratingsRevealAt?.toISOString()).toBe('2026-10-15T15:00:00.000Z');
    await harness.db.update(matches).set({ status: 'completed', durationMin: 90 }).where(eq(matches.id, match.id));
    expect(await adoptOpenEndedMatches(harness.db, client, true, now)).toEqual([]);
    const [historic] = await harness.db.select().from(matches).where(eq(matches.id, match.id));
    expect(historic?.durationMin).toBe(90);
  });

  it("records the immutable actual end and moves status and reveal timing to it", async () => {
    const { host, match } = await seed();
    const endedAt = new Date("2026-10-14T20:52:00.000Z");

    await expect(endMatch(harness.db, null, { matchId: match.id, actorId: host.id, now: endedAt }))
      .resolves.toBe("ended");
    const loaded = await harness.db.transaction(tx => loadMatchForUpdate(tx, match.id));
    expect(matchEndsAt(loaded.facts)).toEqual(endedAt);
    expect(deriveStatus(loaded.facts, loaded.players, loaded.roles, endedAt)).toBe("completed");
    expect(loaded.match?.ratingsRevealAt).toEqual(new Date(endedAt.getTime() + RATING_WINDOW_MS));

    const [event] = await harness.db.select({ kind: events.kind, createdAt: events.createdAt })
      .from(events).where(and(eq(events.matchId, match.id), eq(events.kind, "match.ended")));
    expect(event).toEqual({ kind: "match.ended", createdAt: endedAt });
  });

  it("is idempotent and never moves the first final whistle", async () => {
    const { host, match } = await seed();
    const first = new Date("2026-10-14T20:40:00.000Z");
    await endMatch(harness.db, null, { matchId: match.id, actorId: host.id, now: first });
    await expect(endMatch(harness.db, null, {
      matchId: match.id, actorId: host.id, now: new Date("2026-10-14T20:41:00.000Z"),
    })).resolves.toBe("already_ended");
    const [stored] = await harness.db.select({ endedAt: matches.endedAt }).from(matches)
      .where(eq(matches.id, match.id));
    expect(stored?.endedAt).toEqual(first);
  });

  it("replaces the scheduled attendance close with actual end plus the grace window", async () => {
    vi.stubEnv("BETTER_AUTH_URL", "https://ball.example");
    const { host, match } = await seed();
    await harness.db.insert(events).values({
      kind: "qstash.scheduled",
      matchId: match.id,
      payload: {
        kind: "attendance_close",
        messageId: "scheduled-close",
        notBefore: "2026-10-14T21:50:00.000Z",
      },
    });
    const cancel = vi.fn(async () => undefined);
    const publish = vi.fn(async () => "actual-close");
    const endedAt = new Date("2026-10-14T20:52:00.000Z");

    await endMatch(harness.db, {
      cancel,
      publish,
      createSchedule: vi.fn(),
      listSchedules: vi.fn(),
    }, { matchId: match.id, actorId: host.id, now: endedAt });

    expect(cancel).toHaveBeenCalledWith("scheduled-close");
    expect(publish).toHaveBeenCalledWith(expect.objectContaining({
      notBefore: new Date("2026-10-14T21:12:00.000Z"),
      deduplicationId: expect.stringMatching(new RegExp(`^${match.id}_attendance_close_clock_`)),
    }));
  });

  it("keeps check-in open through actual end plus nineteen minutes, then closes it", async () => {
    vi.stubEnv("CHECKIN_GEOFENCE_BYPASS", "true");
    const { host, stranger, match } = await seed();
    const endedAt = new Date("2026-10-14T20:52:00.000Z");
    await endMatch(harness.db, null, { matchId: match.id, actorId: host.id, now: endedAt });
    const input = { lat: 42.96, lng: -85.67, accuracyM: 10 };

    await expect(checkIn(harness.db, {
      matchId: match.id, userId: host.id, input,
      now: new Date(endedAt.getTime() + 19 * 60_000),
    })).resolves.toMatchObject({ attendance: "late" });
    await expect(checkIn(harness.db, {
      matchId: match.id, userId: stranger.id, input,
      now: new Date(endedAt.getTime() + 20 * 60_000),
    })).rejects.toMatchObject({ code: "outside_checkin_window" });
  });

  it("adjudicates attendance at actual end plus twenty minutes, never before", async () => {
    const { host, match } = await seed();
    const endedAt = new Date("2026-10-14T20:52:00.000Z");
    await endMatch(harness.db, null, { matchId: match.id, actorId: host.id, now: endedAt });

    await expect(adjudicateNoShows(harness.db, {
      matchId: match.id, now: new Date(endedAt.getTime() + 19 * 60_000),
    })).rejects.toMatchObject({ code: "rsvp_closed" });
    await expect(adjudicateNoShows(harness.db, {
      matchId: match.id, now: new Date(endedAt.getTime() + 20 * 60_000),
    })).resolves.toHaveLength(0); // No recorded attendance: do not punish an entire unplayed roster.
  });

  it("refuses a non-controller and any attempt before kickoff", async () => {
    const { host, stranger, match } = await seed();
    const during = new Date("2026-10-14T20:20:00.000Z");
    await expect(endMatch(harness.db, null, { matchId: match.id, actorId: stranger.id, now: during }))
      .rejects.toMatchObject({ code: "forbidden" });
    await expect(endMatch(harness.db, null, {
      matchId: match.id, actorId: host.id, now: new Date("2026-10-14T19:59:59.999Z"),
    })).rejects.toMatchObject({ code: "rsvp_closed" });
  });
});
