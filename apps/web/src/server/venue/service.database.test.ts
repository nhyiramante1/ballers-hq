import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { squadMembers, squads, users, venues } from "@campus-ball/db";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { createSquadVenue, listActiveVenues } from "./service";

describe("squad venues against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => {
    await harness?.close();
  });

  async function seed() {
    const ownerId = crypto.randomUUID();
    const memberId = crypto.randomUUID();
    const outsiderId = crypto.randomUUID();
    await harness.db.insert(users).values([
      { id: ownerId, name: "Owner", email: `${ownerId}@example.com`, emailVerified: false },
      { id: memberId, name: "Member", email: `${memberId}@example.com`, emailVerified: false },
      { id: outsiderId, name: "Outsider", email: `${outsiderId}@example.com`, emailVerified: false },
    ]);
    const [squad, otherSquad] = await harness.db.insert(squads).values([
      { name: "North Ballers", normalizedHandle: `north-${crypto.randomUUID()}`, createdBy: ownerId },
      { name: "South Ballers", normalizedHandle: `south-${crypto.randomUUID()}`, createdBy: outsiderId },
    ]).returning();
    await harness.db.insert(squadMembers).values([
      { squadId: squad!.id, userId: ownerId, role: "owner" },
      { squadId: squad!.id, userId: memberId, role: "member" },
      { squadId: otherSquad!.id, userId: outsiderId, role: "owner" },
    ]);
    return { ownerId, memberId, outsiderId, squad: squad!, otherSquad: otherSquad! };
  }

  const input = {
    name: "North Training Ground", notes: "Use the east gate", pitchCount: 3,
    lat: 42.9634, lng: -85.6681, source: "pin" as const,
  };

  it("creates a squad-owned pitch with the fixed check-in radius and attribution", async () => {
    const f = await seed();
    await expect(createSquadVenue(harness.db, {
      squadId: f.squad.id, userId: f.ownerId, input,
    })).resolves.toMatchObject({
      name: input.name, area: f.squad.name, squadId: f.squad.id,
      addedByName: f.squad.name, notes: input.notes, pitchCount: 3, checkinRadiusM: 200,
    });
  });

  it("refuses ordinary members and non-members with distinct stable errors", async () => {
    const f = await seed();
    await expect(createSquadVenue(harness.db, {
      squadId: f.squad.id, userId: f.memberId, input,
    })).rejects.toMatchObject({ code: "forbidden" });
    await expect(createSquadVenue(harness.db, {
      squadId: f.squad.id, userId: f.outsiderId, input,
    })).rejects.toMatchObject({ code: "not_a_squad_member" });
  });

  it("returns the nearby venues in the conflict details and permits explicit confirmation", async () => {
    const f = await seed();
    await harness.db.insert(venues).values({
      name: "Existing Pitch", area: "Grand Rapids", lat: input.lat, lng: input.lng,
    });
    await expect(createSquadVenue(harness.db, {
      squadId: f.squad.id, userId: f.ownerId, input,
    })).rejects.toMatchObject({ code: "venue_nearby", details: { nearby: [{ name: "Existing Pitch" }] } });
    await expect(createSquadVenue(harness.db, {
      squadId: f.squad.id, userId: f.ownerId, input: { ...input, confirmNearby: true },
    })).resolves.toMatchObject({ name: input.name });
  });

  it("lists recommended venues plus only the viewer's squad pitches in the specified order", async () => {
    const f = await seed();
    await harness.db.insert(venues).values([
      { name: "Zulu Recommended", area: "Grand Rapids", lat: 1, lng: 1 },
      { name: "Alpha Recommended", area: "Grand Rapids", lat: 2, lng: 2 },
      { name: "Beta Squad", area: f.squad.name, lat: 3, lng: 3, squadId: f.squad.id, addedBy: f.ownerId },
      { name: "Hidden Squad", area: f.otherSquad.name, lat: 4, lng: 4, squadId: f.otherSquad.id, addedBy: f.outsiderId },
    ]);
    const rows = await listActiveVenues(harness.db, f.memberId);
    expect(rows.map(row => row.name)).toEqual(["Alpha Recommended", "Zulu Recommended", "Beta Squad"]);
    expect(rows[2]).toMatchObject({ squadId: f.squad.id, addedByName: f.squad.name });
    await expect(listActiveVenues(harness.db, f.outsiderId)).resolves.toEqual([
      expect.objectContaining({ name: "Alpha Recommended", squadId: null }),
      expect.objectContaining({ name: "Zulu Recommended", squadId: null }),
      expect.objectContaining({ name: "Hidden Squad", squadId: f.otherSquad.id }),
    ]);
  });

  it("refuses creation after the squad is archived", async () => {
    const f = await seed();
    await harness.db.update(squads).set({ archivedAt: new Date() });
    await expect(createSquadVenue(harness.db, {
      squadId: f.squad.id, userId: f.ownerId, input,
    })).rejects.toMatchObject({ code: "squad_archived" });
  });

  it("rejects an objectionable pitch name with the dedicated error", async () => {
    const f = await seed();
    await expect(createSquadVenue(harness.db, {
      squadId: f.squad.id, userId: f.ownerId, input: { ...input, name: "Fuck Field" },
    })).rejects.toMatchObject({ code: "name_rejected" });
  });
});
