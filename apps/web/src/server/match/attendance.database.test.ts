import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import {
  accounts,
  events,
  matchPlayers,
  matches,
  profiles,
  ratings,
  squadMembers,
  squads,
  users,
  venues,
} from "@campus-ball/db";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { submitRating } from "../rating/service";
import { adjudicateNoShows, vouchAttendance } from "./attendance";

const NOW = new Date("2026-09-29T22:00:00.000Z");
const KICKOFF = new Date("2026-09-29T20:00:00.000Z");

describe("played never-locked attendance against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => {
    await harness?.close();
  });

  async function seedUser(name: string) {
    const [user] = await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name,
      email: `${name.toLowerCase()}-${crypto.randomUUID()}@example.com`,
      emailVerified: false,
    }).returning();
    if (!user) throw new Error("Failed to seed user");
    await harness.db.insert(accounts).values({
      id: crypto.randomUUID(), userId: user.id,
      accountId: crypto.randomUUID(), providerId: "google",
    });
    await harness.db.insert(profiles).values({ userId: user.id, displayName: name });
    return user;
  }

  async function seedMatch(cancelled = false) {
    const host = await seedUser("Host");
    const player = await seedUser("Player");
    const [squad] = await harness.db.insert(squads).values({
      name: `Attendance ${crypto.randomUUID().slice(0, 8)}`,
      normalizedHandle: `attendance-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: host.id,
    }).returning();
    if (!squad) throw new Error("Failed to seed squad");
    await harness.db.insert(squadMembers).values([
      { squadId: squad.id, userId: host.id, role: "owner" },
      { squadId: squad.id, userId: player.id },
    ]);
    const [venue] = await harness.db.insert(venues).values({
      name: "Attendance Field", area: "Campus", lat: 42.93, lng: -85.58,
    }).returning();
    if (!venue) throw new Error("Failed to seed venue");
    const [match] = await harness.db.insert(matches).values({
      slug: `attendance-${crypto.randomUUID().slice(0, 8)}`,
      squadId: squad.id,
      hostId: host.id,
      venueId: venue.id,
      kickoffAt: KICKOFF,
      durationMin: 60,
      minPlayers: 3,
      status: cancelled ? "cancelled" : "filling",
      cancelledAt: cancelled ? new Date(KICKOFF.getTime() - 60_000) : null,
      lockedAt: null,
      ratingsRevealAt: new Date(NOW.getTime() + 60 * 60_000),
    }).returning();
    if (!match) throw new Error("Failed to seed match");
    const rows = await harness.db.insert(matchPlayers).values([
      {
        matchId: match.id, userId: host.id, rsvp: "in", isVerified: true,
        checkedInAt: KICKOFF, attendance: "present",
      },
      { matchId: match.id, userId: player.id, rsvp: "in", isVerified: true },
    ]).returning();
    const absent = rows.find((row) => row.userId === player.id);
    if (!absent) throw new Error("Failed to seed absent player");
    return { host, player, match, absent };
  }

  it("marks the confirmed roster, records its source, then lets a vouch unlock rating", async () => {
    const world = await seedMatch();

    await expect(adjudicateNoShows(harness.db, { matchId: world.match.id, now: NOW }))
      .resolves.toEqual([world.absent.id]);
    expect((await harness.db.select().from(matchPlayers)
      .where(eq(matchPlayers.id, world.absent.id)))[0]?.attendance).toBe("no_show");
    expect((await harness.db.select().from(events).where(and(
      eq(events.matchId, world.match.id), eq(events.kind, "attendance.close.adjudicated"),
    )))[0]?.payload).toMatchObject({ snapshotSource: "confirmed_at_close" });

    await expect(vouchAttendance(harness.db, {
      matchId: world.match.id,
      playerId: world.absent.id,
      reporterId: world.host.id,
      now: NOW,
    })).resolves.toBe("vouch");
    await expect(submitRating(harness.db, {
      matchId: world.match.id,
      playerId: world.absent.id,
      raterId: world.host.id,
      input: { stars: 4 },
      now: NOW,
    })).resolves.toMatchObject({ playerId: world.absent.id });
    expect(await harness.db.select().from(ratings)).toHaveLength(1);
  });

  it("still skips a cancelled match", async () => {
    const world = await seedMatch(true);

    await expect(adjudicateNoShows(harness.db, { matchId: world.match.id, now: NOW }))
      .resolves.toEqual([]);
    expect((await harness.db.select().from(events).where(and(
      eq(events.matchId, world.match.id), eq(events.kind, "attendance.close.skipped"),
    )))[0]?.payload).toEqual({ reason: "cancelled" });
  });
});
