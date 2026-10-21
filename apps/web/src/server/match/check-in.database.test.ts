import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import {
  events,
  matchPlayers,
  matches,
  profiles,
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

  it.each([[0, "present"], [59_000, "present"], [59_999, "present"], [60_000, "late"]] as const)(
    "persists kickoff + %s ms as %s with the matching audit event", async (offset, attendance) => {
      const kickoff = new Date("2026-10-15T20:00:00Z");
      const f = await seedCheckIn(kickoff);
      const now = new Date(kickoff.getTime() + offset);
      await expect(checkIn(harness.db, { matchId: f.match.id, userId: f.user.id,
        input: { lat: f.venue.lat, lng: f.venue.lng, accuracyM: 1 }, now })).resolves.toMatchObject({ attendance });
      expect((await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, f.match.id)))[0])
        .toMatchObject({ attendance, checkedInAt: now });
      expect((await harness.db.select().from(events).where(eq(events.matchId, f.match.id))).map(row => row.kind))
        .toEqual([`attendance.${attendance}`]);
    },
  );

  it.each([19, 20])("enforces the grace boundary at end plus %s minutes", async minute => {
    const kickoff = new Date("2026-08-17T20:00:00Z");
    const f = await seedCheckIn(kickoff);
    const now = new Date(kickoff.getTime() + (90 + minute) * 60_000);
    const request = checkIn(harness.db, { matchId: f.match.id, userId: f.user.id,
      input: { lat: f.venue.lat, lng: f.venue.lng, accuracyM: 1 }, now });
    if (minute === 19) {
      await expect(request).resolves.toMatchObject({ attendance: "late" });
      expect((await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, f.match.id)))[0])
        .toMatchObject({ attendance: "late", checkedInAt: now });
    } else {
      await expect(request).rejects.toMatchObject({ code: "outside_checkin_window" });
      expect((await harness.db.select().from(matchPlayers).where(eq(matchPlayers.matchId, f.match.id)))[0])
        .toMatchObject({ attendance: "unknown", checkedInAt: null });
    }
  });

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

  it('never stamps a non-founder on a real route check-in', async () => {
    vi.stubEnv('FOUNDING_MEMBER_CUTOFF', '2026-09-01T00:00:00Z');
    const now = new Date('2026-10-20T20:00:00Z'), f = await seedCheckIn(now);
    await harness.db.insert(profiles).values({ userId: f.user.id, displayName: 'Later member', createdAt: new Date('2026-10-01T00:00:00Z') });
    await checkIn(harness.db, { matchId: f.match.id, userId: f.user.id, input: { lat: f.venue.lat, lng: f.venue.lng, accuracyM: 1 }, now });
    expect((await harness.db.select().from(profiles).where(eq(profiles.userId, f.user.id)))[0]?.ogBadgeRevealedAt).toBeNull();
  });

  it("stamps an eligible profile once and does not move the reveal on a later check-in", async () => {
    vi.stubEnv("CHECKIN_GEOFENCE_BYPASS", "true");
    vi.stubEnv("FOUNDING_MEMBER_CUTOFF", "2026-09-01T00:00:00.000Z");
    const firstCheckIn = new Date("2026-08-17T20:00:00.000Z");
    const secondCheckIn = new Date("2026-08-17T20:01:00.000Z");
    const { match, user } = await seedCheckIn(firstCheckIn);
    await harness.db.insert(profiles).values({
      userId: user.id,
      displayName: "Founding Tester",
      createdAt: new Date("2026-08-01T00:00:00.000Z"),
    });
    const input = { lat: 42.928627, lng: -85.58033, accuracyM: 8 };

    await checkIn(harness.db, { matchId: match.id, userId: user.id, input, now: firstCheckIn });
    await expect(harness.db.select({ revealedAt: profiles.ogBadgeRevealedAt })
      .from(profiles).where(eq(profiles.userId, user.id)))
      .resolves.toEqual([{ revealedAt: firstCheckIn }]);

    // This is deliberately sequential. PGlite serialises transactions and cannot prove the
    // concurrent case; the production guarantee comes from `WHERE og_badge_revealed_at IS NULL`.
    await harness.db.update(matchPlayers)
      .set({ checkedInAt: null, attendance: "unknown" })
      .where(eq(matchPlayers.matchId, match.id));
    await checkIn(harness.db, { matchId: match.id, userId: user.id, input, now: secondCheckIn });

    await expect(harness.db.select({ revealedAt: profiles.ogBadgeRevealedAt })
      .from(profiles).where(eq(profiles.userId, user.id)))
      .resolves.toEqual([{ revealedAt: firstCheckIn }]);
  });
});
