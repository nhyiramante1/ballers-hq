import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { matches, squadMembers, squads, users, venues } from "@campus-ball/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { createMatchService } from "./service";

const NOW = new Date("2026-09-13T12:00:00.000Z");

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

  it.each(["forward", "reverse"] as const)(
    "keeps the third-slot and frequent tie-breaks stable for %s insertion order",
    async (order) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(NOW);
      try {
        const definitions = Array.from({ length: 8 }, (_, offset) => {
          const index = offset + 301;
          return { index, name: `Opponent ${index}` };
        });
        const created = new Map<number, Awaited<ReturnType<typeof opponent>>>();
        for (const definition of order === "reverse" ? [...definitions].reverse() : definitions) {
          created.set(definition.index, await opponent(definition.index, definition.name));
        }
        const opponentId = (index: number) => {
          const row = created.get(index);
          if (!row) throw new Error(`Missing opponent ${index}`);
          return row.id;
        };
        const plan: Array<{ awayId: string; kickoffAt: string }> = [];
        const addHistory = (index: number, latestEnd: string, count: number) => {
          for (let offset = 0; offset < count; offset += 1) {
            const end = new Date(new Date(latestEnd).getTime() - offset * 24 * 60 * 60_000);
            plan.push({
              awayId: opponentId(index),
              kickoffAt: new Date(end.getTime() - 60 * 60_000).toISOString(),
            });
          }
        };
        addHistory(301, "2026-09-13T12:00:00.000Z", 1);
        addHistory(302, "2026-09-13T11:00:00.000Z", 1);
        addHistory(303, "2026-09-13T10:00:00.000Z", 1);
        addHistory(304, "2026-09-13T10:00:00.000Z", 6);
        addHistory(305, "2026-09-13T08:00:00.000Z", 7);
        addHistory(306, "2026-09-13T08:00:00.000Z", 5);
        addHistory(307, "2026-09-13T09:00:00.000Z", 5);
        addHistory(308, "2026-09-13T09:00:00.000Z", 5);
        for (const row of order === "reverse" ? [...plan].reverse() : plan) {
          await played(row.awayId, row.kickoffAt);
        }

        const suggestions = await createMatchService(harness.db).suggestSquadOpponents(homeId, hostId);
        expect(suggestions.map(({ id, reason }) => [id, reason])).toEqual([
          [opponentId(301), "recent"],
          [opponentId(302), "recent"],
          [opponentId(303), "recent"],
          [opponentId(305), "frequent"],
          [opponentId(304), "frequent"],
          [opponentId(307), "frequent"],
        ]);
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it("counts a matchup ending at the explicit clock, but leaves one ending 1 ms later discover-only", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    try {
      const exact = await opponent(401, "Exact Boundary");
      const future = await opponent(402, "Future Boundary");
      await played(exact.id, "2026-09-13T11:00:00.000Z");
      await played(future.id, "2026-09-13T11:00:00.001Z");

      expect((await createMatchService(harness.db).suggestSquadOpponents(homeId, hostId))
        .map(({ id, reason }) => [id, reason])).toEqual([
        [exact.id, "recent"],
        [future.id, "discover"],
      ]);
    } finally {
      vi.useRealTimers();
    }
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

  it("finds a close off-app name only in the eligible public opponent pool", async () => {
    const likely = await opponent(501, "Unatletico Madrid");
    await opponent(502, "Unathletico Madrid Juniors", "private");

    await expect(createMatchService(harness.db)
      .matchOffAppOpponentSuggestions(homeId, "Unathletico Madrid", hostId))
      .resolves.toEqual([expect.objectContaining({ id: likely.id, reason: "close" })]);
  });

  it.each(["archivedAt", "suspendedAt"] as const)(
    "requires the selected home squad to remain active when %s is set",
    async (field) => {
      await harness.db.update(squads).set({ [field]: NOW }).where(eq(squads.id, homeId));
      await expect(createMatchService(harness.db).suggestSquadOpponents(homeId, hostId))
        .rejects.toMatchObject({ code: "not_a_squad_member" });
    },
  );
});
