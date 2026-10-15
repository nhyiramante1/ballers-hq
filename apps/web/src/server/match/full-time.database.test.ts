import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { events, matchPlayers, matches, squads, users, venues } from "@campus-ball/db";
import { and, eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { endMatch } from "./full-time";
import { adjudicateNoShows } from "./attendance";
import { checkIn } from "./check-in";
import { loadMatchForUpdate } from "./repository";
import { deriveStatus, matchEndsAt } from "./state";

const RATING_WINDOW_MS = 24 * 60 * 60_000;

describe("full time against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => {
    await harness?.close();
  });

  afterEach(() => vi.unstubAllEnvs());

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
      deduplicationId: `${match.id}_attendance_close_full_time`,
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
    })).resolves.toHaveLength(2);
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
