import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { matches, squadMembers, squads, users, venues } from "@campus-ball/db";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { eq } from "drizzle-orm";
import { createMatchService } from "../match/service";
import { createMockApi, createFixtureState } from "@campus-ball/shared/mock";
import { createSquadVenue, listActiveVenues, listSquadVenues, removeSquadVenue } from "./service";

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

  it("allows ordinary members but refuses non-members", async () => {
    const f = await seed();
    await expect(createSquadVenue(harness.db, {
      squadId: f.squad.id, userId: f.memberId, input,
    })).resolves.toMatchObject({ squadId: f.squad.id });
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

  it("scopes regional recommendations by squad timezone while keeping legacy and squad pitches visible", async () => {
    const f = await seed();
    const londonId = crypto.randomUUID();
    const noSquadId = crypto.randomUUID();
    await harness.db.insert(users).values([
      { id: londonId, name: "London player", email: `${londonId}@example.com`, emailVerified: false },
      { id: noSquadId, name: "No squad", email: `${noSquadId}@example.com`, emailVerified: false },
    ]);
    const [londonSquad] = await harness.db.insert(squads).values({
      name: "London Ballers",
      normalizedHandle: `london-${crypto.randomUUID()}`,
      timezone: "Europe/London",
      createdBy: londonId,
    }).returning();
    await harness.db.insert(squadMembers).values({
      squadId: londonSquad!.id,
      userId: londonId,
      role: "owner",
    });
    await harness.db.insert(venues).values([
      { name: "Detroit Recommended", area: "Michigan", lat: 1, lng: 1, timezone: "America/Detroit" },
      { name: "London Recommended", area: "London", lat: 2, lng: 2, timezone: "Europe/London" },
      { name: "Legacy Global", area: "Anywhere", lat: 3, lng: 3, timezone: null },
      { name: "Detroit Squad Pitch", area: f.squad.name, lat: 4, lng: 4, squadId: f.squad.id },
      { name: "London Squad Pitch", area: londonSquad!.name, lat: 5, lng: 5, squadId: londonSquad!.id },
    ]);

    await expect(listActiveVenues(harness.db, f.memberId)).resolves.toEqual([
      expect.objectContaining({ name: "Detroit Recommended" }),
      expect.objectContaining({ name: "Legacy Global" }),
      expect.objectContaining({ name: "Detroit Squad Pitch", squadId: f.squad.id }),
    ]);
    await expect(listActiveVenues(harness.db, londonId)).resolves.toEqual([
      expect.objectContaining({ name: "Legacy Global" }),
      expect.objectContaining({ name: "London Recommended" }),
      expect.objectContaining({ name: "London Squad Pitch", squadId: londonSquad!.id }),
    ]);
    expect((await listActiveVenues(harness.db, noSquadId)).map(venue => venue.name)).toEqual([
      "Detroit Recommended", "Legacy Global", "London Recommended",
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
  it.each(['adder', 'manager', 'owner', 'member', 'outsider'] as const)('removal authority and mock/server parity for %s', async seat => {
    const f = await seed();
    const pitch = await createSquadVenue(harness.db, { squadId: f.squad.id, userId: f.memberId, input });
    const person = crypto.randomUUID();
    await harness.db.insert(users).values({ id: person, name: 'Other member', email: `${person}@example.com` });
    if (seat === 'member' || seat === 'manager') await harness.db.insert(squadMembers).values({ squadId: f.squad.id,
      userId: person, role: seat === 'manager' ? 'manager' : 'member' });
    const actor = seat === 'adder' ? f.memberId : seat === 'owner' ? f.ownerId : seat === 'outsider' ? f.outsiderId : person;
    const allowed = ['adder', 'manager', 'owner'].includes(seat);
    if (seat !== 'outsider') {
      const rows = await listSquadVenues(harness.db, f.squad.id, actor);
      expect(rows[0]).toMatchObject({ addedByDisplayName: 'Member', canRemove: allowed });
    } else {
      await expect(listSquadVenues(harness.db, f.squad.id, actor)).rejects.toMatchObject({ code: 'not_a_squad_member' });
    }
    const real = removeSquadVenue(harness.db, { squadId: f.squad.id, venueId: pitch.id, userId: actor });
    const state = createFixtureState(), squad = state.squads[0]!;
    squad.createdBy = state.players.find(row => row.id !== state.currentUserId)!.id;
    squad.memberRoles = { [state.currentUserId]: seat === 'owner' ? 'owner' : seat === 'manager' ? 'manager' : 'member' };
    if (seat === 'outsider') squad.memberIds = squad.memberIds.filter(id => id !== state.currentUserId);
    const addedBy = seat === 'adder' ? state.currentUserId : squad.createdBy;
    const mock = createMockApi(state, { squadVenues: [{ venue: { ...pitch, squadId: squad.id }, addedBy }] });
    const result = mock.removeSquadVenue(squad.id, pitch.id);
    if (allowed) {
      await expect(real).resolves.toEqual([]); await expect(result).resolves.toEqual([]);
      expect((await listActiveVenues(harness.db, f.memberId)).some(row => row.id === pitch.id)).toBe(false);
      expect((await mock.listVenues()).some(row => row.id === pitch.id)).toBe(false);
    } else {
      const code = seat === 'outsider' ? 'not_a_squad_member' : 'forbidden';
      await expect(real).rejects.toMatchObject({ code }); await expect(result).rejects.toMatchObject({ code });
    }
  });

  it('does not remove curated venues or pitches belonging to another squad', async () => {
    const f = await seed();
    const [curated, other] = await harness.db.insert(venues).values([
      { name: 'Curated', area: 'Campus', lat: 1, lng: 1 },
      { name: 'Other squad', area: 'South', lat: 2, lng: 2, squadId: f.otherSquad.id, addedBy: f.outsiderId },
    ]).returning();
    for (const venue of [curated!, other!]) await expect(removeSquadVenue(harness.db, {
      squadId: f.squad.id, userId: f.ownerId, venueId: venue.id,
    })).rejects.toMatchObject({ code: 'not_found' });
    expect((await harness.db.select().from(venues)).every(row => row.isActive)).toBe(true);
  });

  it('soft removal preserves an upcoming match location while hiding the pitch from active lists', async () => {
    const f = await seed();
    const pitch = await createSquadVenue(harness.db, { squadId: f.squad.id, userId: f.memberId, input });
    const [match] = await harness.db.insert(matches).values({ slug: crypto.randomUUID(), squadId: f.squad.id,
      hostId: f.ownerId, venueId: pitch.id, minPlayers: 4, kickoffAt: new Date(Date.now() + 86_400_000) }).returning();
    await removeSquadVenue(harness.db, { squadId: f.squad.id, userId: f.memberId, venueId: pitch.id });
    const [stored] = await harness.db.select().from(venues).where(eq(venues.id, pitch.id));
    expect(stored?.isActive).toBe(false);
    expect(await listSquadVenues(harness.db, f.squad.id, f.memberId)).toEqual([]);
    expect((await createMatchService(harness.db).get(match!.id, f.ownerId)).venue).toMatchObject({ id: pitch.id, name: input.name });
  });

  it.each(['archivedAt', 'suspendedAt'] as const)('refuses add, list and remove on a squad with %s', async field => {
    const f = await seed();
    const pitch = await createSquadVenue(harness.db, { squadId: f.squad.id, userId: f.memberId, input });
    await harness.db.update(squads).set({ [field]: new Date() }).where(eq(squads.id, f.squad.id));
    const code = field === 'archivedAt' ? 'squad_archived' : 'squad_not_found';
    await expect(createSquadVenue(harness.db, { squadId: f.squad.id, userId: f.memberId, input })).rejects.toMatchObject({ code });
    await expect(listSquadVenues(harness.db, f.squad.id, f.memberId)).rejects.toMatchObject({ code });
    await expect(removeSquadVenue(harness.db, { squadId: f.squad.id, venueId: pitch.id, userId: f.memberId })).rejects.toMatchObject({ code });
  });

});
