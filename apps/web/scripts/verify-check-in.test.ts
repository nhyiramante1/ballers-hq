/**
 * Real-database acceptance test for CB-3. Run deliberately with:
 *   pnpm --filter @campus-ball/web test:integration
 */
import { config as loadEnv } from "dotenv";
import { afterAll, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { ensureLegacySquad } from "./squad-fixture";

loadEnv({ path: ".env.local", quiet: true });

const { events, getDb, matchPlayers, matches, users, venues } =
  await import("@campus-ball/db");
const { ApiError } = await import("../src/server/errors");
const { checkIn } = await import("../src/server/match/check-in");

const db = getDb();
const userId = crypto.randomUUID();
const venueId = crypto.randomUUID();
const presentMatchId = crypto.randomUUID();
const lateMatchId = crypto.randomUUID();
const matchIds = [presentMatchId, lateMatchId];

afterAll(async () => {
  await db.delete(events).where(inArray(events.matchId, matchIds));
  await db.delete(matchPlayers).where(inArray(matchPlayers.matchId, matchIds));
  await db.delete(matches).where(inArray(matches.id, matchIds));
  await db.delete(venues).where(eq(venues.id, venueId));
  await db.delete(users).where(eq(users.id, userId));
});

it("reads the venue radius, classifies attendance, and accepts only one duplicate tap", async () => {
  const now = new Date();
  const presentKickoff = new Date(now.getTime() + 5 * 60_000);
  const lateKickoff = new Date(now.getTime() - 5 * 60_000);

  await db.insert(users).values({
    id: userId,
    name: "Check-in Player",
    email: `${userId}@example.test`,
  });
  await db.insert(venues).values({
    id: venueId,
    name: "Check-in Test Field",
    area: "Test",
    lat: 42.928627,
    lng: -85.58033,
    checkinRadiusM: 120,
  });
  // CB-27: matches.squad_id is NOT NULL, so this fixture needs a squad.
  const squadId = await ensureLegacySquad(db, userId);
  await db.insert(matches).values([
    {
      id: presentMatchId,
      slug: `present-${presentMatchId.slice(0, 8)}`,
      squadId,
      hostId: userId,
      venueId,
      kickoffAt: presentKickoff,
      minPlayers: 2,
      status: "filling" as const,
    },
    {
      id: lateMatchId,
      slug: `late-${lateMatchId.slice(0, 8)}`,
      squadId,
      hostId: userId,
      venueId,
      kickoffAt: lateKickoff,
      minPlayers: 2,
      status: "live" as const,
    },
  ]);
  await db.insert(matchPlayers).values(
    matchIds.map((matchId) => ({
      matchId,
      userId,
      rsvp: "in" as const,
      isVerified: true,
    })),
  );

  const about150mNorth = { lat: 42.929977, lng: -85.58033, accuracyM: 8 };
  await expect(checkIn(db, {
    matchId: presentMatchId,
    userId,
    input: about150mNorth,
    now,
  })).rejects.toMatchObject({ code: "outside_checkin_radius" });

  // The same coordinates become valid only after the stored venue radius changes.
  // This proves the backend reads venues.checkin_radius_m instead of assuming 250.
  await db.update(venues).set({ checkinRadiusM: 220 }).where(eq(venues.id, venueId));
  const simultaneous = await Promise.allSettled([
    checkIn(db, { matchId: presentMatchId, userId, input: about150mNorth, now }),
    checkIn(db, { matchId: presentMatchId, userId, input: about150mNorth, now }),
  ]);
  expect(simultaneous.filter((result) => result.status === "fulfilled")).toHaveLength(1);
  const rejection = simultaneous.find((result) => result.status === "rejected");
  expect(rejection?.status).toBe("rejected");
  if (rejection?.status === "rejected") {
    const reason: unknown = rejection.reason;
    expect(reason).toBeInstanceOf(ApiError);
    expect(reason).toMatchObject({ code: "already_checked_in" });
  }

  const late = await checkIn(db, {
    matchId: lateMatchId,
    userId,
    input: { lat: 42.928627, lng: -85.58033, accuracyM: null },
    now,
  });
  expect(late.attendance).toBe("late");

  const recorded = await db.select().from(events).where(inArray(events.matchId, matchIds));
  expect(recorded.filter((event) => event.kind === "attendance.present")).toHaveLength(1);
  expect(recorded.filter((event) => event.kind === "attendance.late")).toHaveLength(1);
});
