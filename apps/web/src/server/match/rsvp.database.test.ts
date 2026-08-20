import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { matchPlayers, matches, squadMembers, squads, users, venues } from "@campus-ball/db";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { setRsvp } from "./rsvp";

describe("RSVP squad authorization against a real database", () => {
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
      emailVerified: true,
    }).returning();
    if (!user) throw new Error("failed to seed user");
    return user;
  }

  async function seedMatch() {
    const host = await seedUser("Host");
    const member = await seedUser("Member");
    const outsider = await seedUser("Outsider");
    const [squad] = await harness.db.insert(squads).values({
      name: "Mandem",
      normalizedHandle: `mandem-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: host.id,
    }).returning();
    if (!squad) throw new Error("failed to seed squad");
    await harness.db.insert(squadMembers).values([
      { squadId: squad.id, userId: host.id },
      { squadId: squad.id, userId: member.id },
    ]);
    const [venue] = await harness.db.insert(venues).values({
      name: "Field", area: "Campus", lat: 42.93, lng: -85.58,
    }).returning();
    if (!venue) throw new Error("failed to seed venue");
    const [match] = await harness.db.insert(matches).values({
      slug: crypto.randomUUID().replaceAll("-", "").slice(0, 12),
      squadId: squad.id,
      hostId: host.id,
      venueId: venue.id,
      kickoffAt: new Date(Date.now() + 24 * 60 * 60_000),
      durationMin: 90,
      minPlayers: 5,
      status: "filling",
    }).returning();
    if (!match) throw new Error("failed to seed match");
    await harness.db.insert(matchPlayers).values({
      matchId: match.id, userId: host.id, rsvp: "in", source: "app", isVerified: true,
    });
    return { host, member, outsider, squad, match };
  }

  it("lets a current squad member make a new RSVP", async () => {
    const { member, match } = await seedMatch();

    await setRsvp(harness.db, { matchId: match.id, userId: member.id, requested: "in" });

    const rows = await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, match.id), eq(matchPlayers.userId, member.id),
    ));
    expect(rows).toHaveLength(1);
  });

  it("does not let a non-member turn a leaked match id into roster access", async () => {
    const { outsider, match } = await seedMatch();

    await expect(setRsvp(harness.db, {
      matchId: match.id, userId: outsider.id, requested: "in",
    })).rejects.toMatchObject({ code: "not_found" });

    const rows = await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, match.id), eq(matchPlayers.userId, outsider.id),
    ));
    expect(rows).toHaveLength(0);
  });

  it("still lets a former member manage an RSVP that already exists", async () => {
    const { member, squad, match } = await seedMatch();
    await harness.db.insert(matchPlayers).values({
      matchId: match.id, userId: member.id, rsvp: "in", source: "app", isVerified: true,
    });
    await harness.db.delete(squadMembers).where(and(
      eq(squadMembers.squadId, squad.id), eq(squadMembers.userId, member.id),
    ));

    await setRsvp(harness.db, { matchId: match.id, userId: member.id, requested: "out" });

    const [row] = await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, match.id), eq(matchPlayers.userId, member.id),
    ));
    expect(row?.rsvp).toBe("out");
  });

  it("does not let a former member turn an old out row into a new commitment", async () => {
    const { member, squad, match } = await seedMatch();
    await harness.db.insert(matchPlayers).values({
      matchId: match.id, userId: member.id, rsvp: "out", source: "app", isVerified: true,
    });
    await harness.db.delete(squadMembers).where(and(
      eq(squadMembers.squadId, squad.id), eq(squadMembers.userId, member.id),
    ));

    await expect(setRsvp(harness.db, {
      matchId: match.id, userId: member.id, requested: "in",
    })).rejects.toMatchObject({ code: "not_found" });

    const [row] = await harness.db.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, match.id), eq(matchPlayers.userId, member.id),
    ));
    expect(row?.rsvp).toBe("out");
  });
});
