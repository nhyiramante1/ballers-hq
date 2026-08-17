import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import {
  events,
  matchPlayers,
  matches,
  squads,
  users,
  venues,
} from "@campus-ball/db";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { checkIn, distanceMetres } from "./check-in";

describe("check-in geofence bypass against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  afterAll(async () => {
    await harness?.close();
  });

  async function seedCheckIn(now: Date) {
    const [user] = await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name: "Remote Tester",
      email: `remote-${crypto.randomUUID()}@example.com`,
      emailVerified: false,
    }).returning();
    const [squad] = await harness.db.insert(squads).values({
      name: "Test Squad",
      normalizedHandle: `test-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: user!.id,
    }).returning();
    const [venue] = await harness.db.insert(venues).values({
      name: "Phi Chi Field",
      area: "Calvin University",
      lat: 42.928627,
      lng: -85.58033,
      checkinRadiusM: 120,
    }).returning();
    const [match] = await harness.db.insert(matches).values({
      slug: crypto.randomUUID().slice(0, 12),
      squadId: squad!.id,
      hostId: user!.id,
      venueId: venue!.id,
      kickoffAt: now,
      durationMin: 90,
      minPlayers: 1,
      status: "locked",
      lockedAt: new Date(now.getTime() - 60_000),
    }).returning();
    await harness.db.insert(matchPlayers).values({
      matchId: match!.id,
      userId: user!.id,
      rsvp: "in",
      source: "app",
      isVerified: true,
    });
    return { match: match!, user: user!, venue: venue! };
  }

  it("records the honest remote distance and skipped verification marker", async () => {
    vi.stubEnv("CHECKIN_GEOFENCE_BYPASS", "true");
    const now = new Date("2026-08-17T20:00:00.000Z");
    const { match, user, venue } = await seedCheckIn(now);
    const submitted = { lat: 40.7128, lng: -74.006, accuracyM: 12 };
    const distanceM = distanceMetres(submitted, venue);

    await expect(checkIn(harness.db, {
      matchId: match.id,
      userId: user.id,
      input: submitted,
      now,
    })).resolves.toMatchObject({
      attendance: "present",
      distanceM,
      verificationSkipped: true,
    });

    await expect(harness.db.select({
      attendance: matchPlayers.attendance,
      checkedInAt: matchPlayers.checkedInAt,
    }).from(matchPlayers).where(eq(matchPlayers.matchId, match.id)))
      .resolves.toMatchObject([{ attendance: "present", checkedInAt: now }]);

    const [event] = await harness.db.select({ payload: events.payload })
      .from(events)
      .where(eq(events.matchId, match.id));
    expect(event?.payload).toMatchObject({
      distanceM: Math.round(distanceM),
      accuracyM: 12,
      radiusM: 120,
      verificationSkipped: true,
    });
  });
});
