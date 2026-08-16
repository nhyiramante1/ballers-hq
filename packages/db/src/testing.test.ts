import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { createTestDatabase, type TestDatabase } from "./testing";
import { matches, squads, users, venues } from "./schema";

/**
 * Tests of the harness itself.
 *
 * A harness nobody has checked is worse than no harness: every test written on top of it
 * inherits its claims. These assert the four properties the rest of the suite will rely on —
 * that the migrations really ran, that real constraints are enforced, that real transactions
 * roll back, and that `reset` empties the tables between tests.
 */
describe("the test database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => {
    await harness?.close();
  });

  /**
   * `users.id` is the one primary key in this schema with no database default — Better Auth
   * generates it in application code. Everything else is `defaultRandom()`. Stated here
   * because the harness surfaced it: an insert without an id fails with a null-violation on
   * `id`, which reads like a harness bug and is not one.
   */
  const seedHost = async () => {
    const [user] = await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name: "Test Host",
      email: `host-${crypto.randomUUID()}@example.com`,
      emailVerified: false,
    }).returning();
    return user!;
  };

  const seedVenue = async () => {
    const [venue] = await harness.db.insert(venues).values({
      name: "Phi Chi Field", area: "Calvin University", lat: 42.93, lng: -85.58,
    }).returning();
    return venue!;
  };

  it("has the tables the migrations create, including CB-27's", async () => {
    // `squads` arrived in migration 0001. Its presence is what proves the migrations were
    // replayed rather than `schema.ts` being pushed straight in.
    await expect(harness.db.select().from(squads)).resolves.toEqual([]);
    await expect(harness.db.select().from(matches)).resolves.toEqual([]);
  });

  /**
   * The constraint that took production down.
   *
   * `matches.squad_id` became NOT NULL at ~00:49Z on 2026-08-16 while the deployed code did
   * not set it, and every match creation failed until CB-27 shipped. A harness that cannot
   * reproduce that failure cannot be trusted to catch the next one.
   *
   * Every other required column is supplied, so the only thing missing is the squad. An
   * earlier version of this test also left `venue_id` null and would have passed on the
   * wrong constraint entirely — a check that cannot distinguish the states it claims to,
   * which is the failure this board keeps naming.
   */
  it("enforces the not-null squad on a match, as the real database does", async () => {
    const host = await seedHost();
    const venue = await seedVenue();

    await expect(
      harness.db.insert(matches).values({
        slug: `no-squad-${crypto.randomUUID().slice(0, 8)}`,
        hostId: host.id,
        venueId: venue.id,
        kickoffAt: new Date("2026-09-01T20:00:00.000Z"),
        durationMin: 90,
        minPlayers: 10,
      } as never),
    ).rejects.toThrow(/squad_id/);

    // The same row with a squad succeeds, which is what makes the failure above about the
    // squad rather than about anything else on the row.
    const [squad] = await harness.db.insert(squads).values({
      name: "Test Squad", normalizedHandle: `test-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: host.id,
    }).returning();
    await expect(
      harness.db.insert(matches).values({
        slug: `with-squad-${crypto.randomUUID().slice(0, 8)}`,
        squadId: squad!.id,
        hostId: host.id,
        venueId: venue.id,
        kickoffAt: new Date("2026-09-01T20:00:00.000Z"),
        durationMin: 90,
        minPlayers: 10,
      }),
    ).resolves.toBeDefined();
  });

  it("enforces the unique squad handle", async () => {
    const host = await seedHost();
    const values = { name: "Same Handle", normalizedHandle: "same-handle", createdBy: host.id };

    await harness.db.insert(squads).values(values);

    await expect(harness.db.insert(squads).values(values)).rejects.toThrow();
  });

  it("rolls a transaction back, so a failed write leaves nothing behind", async () => {
    const host = await seedHost();

    await expect(harness.db.transaction(async (tx) => {
      await tx.insert(squads).values({
        name: "Rolled Back", normalizedHandle: "rolled-back", createdBy: host.id,
      });
      throw new Error("abandon");
    })).rejects.toThrow("abandon");

    // The whole point of the harness. A fake `Db` that runs the callback and returns cannot
    // tell you this, and the leave transaction's correctness is entirely about it.
    await expect(harness.db.select().from(squads)).resolves.toEqual([]);
  });

  it("empties the tables between tests", async () => {
    // Without this, a row inserted here would still exist in the next test and the failure
    // would surface somewhere unrelated to the cause.
    await seedHost();

    await harness.reset();

    await expect(harness.db.select().from(users)).resolves.toEqual([]);
  });
});
