import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import {
  matchPlayers,
  matches,
  profiles,
  squadMembers,
  squads,
  users,
  venues,
} from "@campus-ball/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createMatchService } from "./service";

describe("match-list account mode against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });
  afterAll(async () => harness?.close());

  async function person(name: string) {
    const [user] = await harness.db.insert(users).values({
      id: crypto.randomUUID(), name, email: `${crypto.randomUUID()}@example.com`, emailVerified: false,
    }).returning();
    if (!user) throw new Error("Failed to seed person");
    await harness.db.insert(profiles).values({ userId: user.id, displayName: name });
    return user;
  }

  async function seed() {
    const organizer = await person("Organiser");
    const home = await person("Home chair");
    const away = await person("Away chair");
    const [homeSquad, awaySquad] = await harness.db.insert(squads).values([
      { name: "Home", normalizedHandle: `home-${crypto.randomUUID().slice(0, 8)}`, createdBy: home.id },
      { name: "Away", normalizedHandle: `away-${crypto.randomUUID().slice(0, 8)}`, createdBy: away.id },
    ]).returning();
    const [venue] = await harness.db.insert(venues).values({
      name: "Mode Field", area: "Calvin University", lat: 42.93, lng: -85.58,
    }).returning();
    if (!homeSquad || !awaySquad || !venue) throw new Error("Failed to seed fixture facts");
    await harness.db.insert(squadMembers).values([
      { squadId: homeSquad.id, userId: home.id, role: "owner" },
      { squadId: awaySquad.id, userId: away.id, role: "owner" },
    ]);
    const kickoffAt = new Date(Date.now() + 3_600_000);
    const [fixture, ordinary] = await harness.db.insert(matches).values([
      {
        slug: `fixture-${crypto.randomUUID().slice(0, 8)}`,
        squadId: homeSquad.id, awaySquadId: awaySquad.id, hostId: organizer.id,
        organizerUserId: organizer.id, venueId: venue.id, kickoffAt,
        durationMin: 90, minPlayers: 5, status: "filling",
      },
      {
        slug: `ordinary-${crypto.randomUUID().slice(0, 8)}`,
        squadId: homeSquad.id, hostId: organizer.id, venueId: venue.id,
        kickoffAt: new Date(kickoffAt.getTime() + 7_200_000),
        durationMin: 90, minPlayers: 5, status: "filling",
      },
    ]).returning();
    if (!fixture || !ordinary) throw new Error("Failed to seed matches");
    return { organizer, home, away, fixture, ordinary };
  }

  it("serves an organiser only fixture rows in organising mode but preserves the legacy list", async () => {
    const { organizer, fixture, ordinary } = await seed();
    const service = createMatchService(harness.db);
    await harness.db.update(profiles).set({ appMode: "organizing" })
      .where(eq(profiles.userId, organizer.id));

    expect((await service.list(organizer.id, true, true)).map(row => row.id))
      .toEqual([fixture.id]);
    expect((await service.list(organizer.id, true, false)).map(row => row.id))
      .toEqual([fixture.id, ordinary.id]);
  });

  it.each(["home", "away"] as const)("keeps the %s chair's fixture in playing mode", async (chair) => {
    const seeded = await seed();
    const user = chair === "home" ? seeded.home : seeded.away;
    expect((await createMatchService(harness.db).list(user.id, true, true)).map(row => row.id))
      .toContain(seeded.fixture.id);
  });

  it("keeps an organiser's own confirmed match reachable in playing mode", async () => {
    const { organizer, fixture } = await seed();
    await harness.db.insert(matchPlayers).values({
      matchId: fixture.id, userId: organizer.id, rsvp: "in", source: "app", isVerified: true,
    });
    expect((await createMatchService(harness.db).list(organizer.id, true, true)).map(row => row.id))
      .toContain(fixture.id);
  });
});
