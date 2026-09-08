import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { events, matchPlayers, matches, squadMembers, squads, users, venues } from "@campus-ball/db";
import type { CreateMatchInput } from "@campus-ball/shared";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "../errors";
import { createMatchService } from "./service";

describe("multi-squad match creation against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
    // Creation deliberately skips external scheduling outside production when no token exists.
    vi.stubEnv("QSTASH_TOKEN", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  afterAll(async () => {
    await harness?.close();
  });

  async function seedUser(name: string) {
    const [user] = await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name,
      email: `${name.toLowerCase().replace(/\W/g, "")}-${crypto.randomUUID()}@example.com`,
      emailVerified: false,
    }).returning();
    if (!user) throw new Error("Failed to seed user");
    return user;
  }

  async function seedSquad(createdBy: string, name: string, memberIds: string[], archived = false) {
    const [squad] = await harness.db.insert(squads).values({
      name,
      normalizedHandle: `${name.toLowerCase().replace(/\W/g, "-")}-${crypto.randomUUID().slice(0, 8)}`,
      createdBy,
      archivedAt: archived ? new Date("2026-08-19T12:00:00.000Z") : null,
    }).returning();
    if (!squad) throw new Error("Failed to seed squad");
    if (memberIds.length > 0) {
      await harness.db.insert(squadMembers).values(
        memberIds.map((userId) => ({ squadId: squad.id, userId })),
      );
    }
    return squad;
  }

  async function seedVenue() {
    const [venue] = await harness.db.insert(venues).values({
      name: "Phi Chi Field",
      area: "Calvin University",
      lat: 42.93,
      lng: -85.58,
    }).returning();
    if (!venue) throw new Error("Failed to seed venue");
    return venue;
  }

  function input(venueId: string, squadId?: string): CreateMatchInput {
    return {
      ...(squadId === undefined ? {} : { squadId }),
      venueId,
      kickoffAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      durationMin: 90,
      minPlayers: 4,
      maxPlayers: 12,
      teamMode: "auto",
      requiredRoles: ["ball"],
      notes: null,
    };
  }

  async function expectCode(promise: Promise<unknown>, code: ApiError["code"]): Promise<void> {
    await expect(promise).rejects.toMatchObject({ code });
  }

  it("creates in the explicitly selected one of two joined squads", async () => {
    const host = await seedUser("Host");
    const venue = await seedVenue();
    await seedSquad(host.id, "Mandem Ballers", [host.id]);
    const selected = await seedSquad(host.id, "Monday 5v5s", [host.id]);

    const created = await createMatchService(harness.db).create(input(venue.id, selected.id), host.id);

    // The seeded squad takes the column default, so this also pins that a squad created
        // without an offered zone is still readable rather than carrying an empty string.
        expect(created.squad).toEqual({
          id: selected.id,
          name: selected.name,
          crest: null,
          timezone: "America/Detroit",
        });
    const rows = await harness.db.select().from(matches);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.squadId).toBe(selected.id);
  });

  it("keeps the one-squad fallback for the existing create screens", async () => {
    const host = await seedUser("Host");
    const venue = await seedVenue();
    const onlySquad = await seedSquad(host.id, "Only Squad", [host.id]);

    const created = await createMatchService(harness.db).create(input(venue.id), host.id);

    expect(created.squad.id).toBe(onlySquad.id);
  });

  it("ignores an archived membership when resolving the one active squad", async () => {
    const host = await seedUser("Host");
    const venue = await seedVenue();
    await seedSquad(host.id, "Archived Squad", [host.id], true);
    const activeSquad = await seedSquad(host.id, "Active Squad", [host.id]);

    const created = await createMatchService(harness.db).create(input(venue.id), host.id);

    expect(created.squad.id).toBe(activeSquad.id);
  });

  it("refuses an omitted squad when every membership is archived", async () => {
    const host = await seedUser("Host");
    const venue = await seedVenue();
    await seedSquad(host.id, "Archived Squad", [host.id], true);

    await expectCode(createMatchService(harness.db).create(input(venue.id), host.id),
      "not_a_squad_member");
    expect(await harness.db.select().from(matches)).toHaveLength(0);
  });

  it("refuses to guess when the host belongs to multiple active squads", async () => {
    const host = await seedUser("Host");
    const venue = await seedVenue();
    await seedSquad(host.id, "First Squad", [host.id]);
    await seedSquad(host.id, "Second Squad", [host.id]);

    await expectCode(createMatchService(harness.db).create(input(venue.id), host.id), "validation_failed");
    expect(await harness.db.select().from(matches)).toHaveLength(0);
    expect(await harness.db.select().from(matchPlayers)).toHaveLength(0);
    expect(await harness.db.select().from(events)).toHaveLength(0);
  });

  it.each([
    ["unknown", "squad_not_found"],
    ["archived", "squad_archived"],
    ["not joined", "not_a_squad_member"],
  ] as const)("refuses an explicitly selected %s squad without partial writes", async (kind, code) => {
    const host = await seedUser("Host");
    const other = await seedUser("Other");
    const venue = await seedVenue();
    let squadId = crypto.randomUUID();
    if (kind === "archived") {
      squadId = (await seedSquad(host.id, "Archived Squad", [host.id], true)).id;
    } else if (kind === "not joined") {
      squadId = (await seedSquad(other.id, "Other Squad", [other.id])).id;
    }

    await expectCode(createMatchService(harness.db).create(input(venue.id, squadId), host.id), code);
    expect(await harness.db.select().from(matches)).toHaveLength(0);
    expect(await harness.db.select().from(matchPlayers)).toHaveLength(0);
    expect(await harness.db.select().from(events)).toHaveLength(0);
  });
});
