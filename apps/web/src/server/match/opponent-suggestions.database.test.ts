import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { matches, squadMembers, squads, users, venues } from "@campus-ball/db";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { createMatchService } from "./service";

describe("squad opponent suggestions against a real database", () => {
  let harness: TestDatabase;
  let hostId: string;
  let venueId: string;
  let homeId: string;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
    hostId = crypto.randomUUID();
    await harness.db.insert(users).values({
      id: hostId,
      name: "Host",
      email: `host-${crypto.randomUUID()}@example.com`,
      emailVerified: false,
    });
    const [venue] = await harness.db.insert(venues).values({
      name: "Suggestion Pitch",
      area: "Campus",
      lat: 42.93,
      lng: -85.58,
    }).returning();
    const [home] = await harness.db.insert(squads).values({
      id: "60000000-0000-4000-8000-000000000001",
      name: "Home",
      normalizedHandle: "home",
      createdBy: hostId,
    }).returning();
    if (!venue || !home) throw new Error("Failed to seed suggestion world");
    venueId = venue.id;
    homeId = home.id;
    await harness.db.insert(squadMembers).values({ squadId: homeId, userId: hostId });
  });

  afterAll(async () => {
    await harness?.close();
  });

  async function opponent(index: number, name: string, availability: "public" | "private" | "archived" | "suspended" = "public") {
    const id = `60000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
    const [row] = await harness.db.insert(squads).values({
      id,
      name,
      normalizedHandle: name.toLowerCase().replace(/\W+/g, "-"),
      createdBy: hostId,
      visibility: availability === "private" ? "private" : "public",
      archivedAt: availability === "archived" ? new Date("2026-09-01T00:00:00.000Z") : null,
      suspendedAt: availability === "suspended" ? new Date("2026-09-01T00:00:00.000Z") : null,
    }).returning();
    if (!row) throw new Error("Failed to seed opponent");
    return row;
  }

  async function played(
    awayId: string,
    kickoffAt: string,
    options: { accepted?: boolean; cancelled?: boolean; reversed?: boolean } = {},
  ) {
    const reversed = options.reversed ?? false;
    await harness.db.insert(matches).values({
      slug: crypto.randomUUID(),
      squadId: reversed ? awayId : homeId,
      awaySquadId: reversed ? homeId : awayId,
      awaySquadAcceptedAt: options.accepted === false ? null : new Date("2026-09-01T00:00:00.000Z"),
      hostId,
      venueId,
      kickoffAt: new Date(kickoffAt),
      durationMin: 60,
      minPlayers: 2,
      status: options.cancelled ? "cancelled" : "completed",
      cancelledAt: options.cancelled ? new Date(kickoffAt) : null,
    });
  }

  it("ranks verified two-direction history and excludes ineligible or unverified opponents", async () => {
    const recentA = await opponent(101, "Recent A");
    const recentB = await opponent(102, "Recent B");
    const recentC = await opponent(103, "Recent C");
    const frequentD = await opponent(104, "Frequent D");
    const frequentE = await opponent(105, "Frequent E");
    const frequentF = await opponent(106, "Frequent F");
    const pending = await opponent(107, "Pending");
    const privateSquad = await opponent(108, "Private", "private");
    const cancelled = await opponent(109, "Cancelled");
    const archived = await opponent(110, "Archived", "archived");
    const suspended = await opponent(111, "Suspended", "suspended");

    await played(recentA.id, "2026-09-12T20:00:00.000Z", { reversed: true });
    await played(recentC.id, "2026-09-11T20:00:00.000Z");
    await played(recentB.id, "2026-09-11T20:00:00.000Z");
    for (let index = 0; index < 4; index += 1) {
      await played(frequentD.id, `2026-09-0${index + 1}T20:00:00.000Z`);
      await played(frequentE.id, `2026-09-0${index + 1}T20:00:00.000Z`);
    }
    await played(frequentD.id, "2026-09-05T20:00:00.000Z", { reversed: true });
    for (let index = 0; index < 2; index += 1) {
      await played(frequentF.id, `2026-09-0${index + 1}T20:00:00.000Z`);
    }
    await played(pending.id, "2026-09-12T22:00:00.000Z", { accepted: false });
    await played(privateSquad.id, "2026-09-12T23:00:00.000Z");
    await played(cancelled.id, "2026-09-12T23:30:00.000Z", { cancelled: true });
    await played(archived.id, "2026-09-12T23:40:00.000Z");
    await played(suspended.id, "2026-09-12T23:50:00.000Z");

    const suggestions = await createMatchService(harness.db).suggestSquadOpponents(homeId, hostId);
    expect(suggestions.map(({ id, reason }) => [id, reason])).toEqual([
      [recentA.id, "recent"],
      [recentB.id, "recent"],
      [recentC.id, "recent"],
      [frequentD.id, "frequent"],
      [frequentE.id, "frequent"],
      [frequentF.id, "frequent"],
    ]);
  });

  it("fills empty history from public discovery, excludes home, and requires active membership", async () => {
    const alpha = await opponent(201, "Alpha");
    const bravo = await opponent(202, "Bravo");
    const future = await opponent(206, "Future");
    await opponent(203, "Hidden", "private");
    await opponent(204, "Archived", "archived");
    await opponent(205, "Suspended", "suspended");
    await played(future.id, "2099-09-12T20:00:00.000Z");

    const service = createMatchService(harness.db);
    const suggestions = await service.suggestSquadOpponents(homeId, hostId);
    expect(suggestions.map(({ id, reason }) => [id, reason])).toEqual([
      [alpha.id, "discover"],
      [bravo.id, "discover"],
      [future.id, "discover"],
    ]);
    await expect(service.suggestSquadOpponents(homeId, crypto.randomUUID()))
      .rejects.toMatchObject({ code: "not_a_squad_member" });
  });
});
