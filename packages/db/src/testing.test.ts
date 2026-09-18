import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { count, sql } from "drizzle-orm";

import { createTestDatabase, type TestDatabase } from "./testing";
import { accounts, events, matches, matchPlayers, profiles, squadMembers, squads, users, venues } from "./schema";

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

  // Local row-explicit fixture: deliberately not a shared service-test fixture. Nine rows
  // exercise both cascading and restrictive FKs, plus the independent venue table.
  async function seedGraph(db: Pick<TestDatabase["db"], "insert">, key = crypto.randomUUID()) {
    await db.insert(users).values({ id: key, name: "Graph host", email: `${key}@example.com` });
    await db.insert(accounts).values({
      id: crypto.randomUUID(), userId: key, accountId: key, providerId: "fixture",
    });
    await db.insert(profiles).values({ userId: key, displayName: "Graph host" });
    const [venue] = await db.insert(venues).values({ name: "Graph venue", area: "Test", lat: 1, lng: 2 }).returning();
    const [squad] = await db.insert(squads).values({
      name: "Graph squad", normalizedHandle: key, createdBy: key,
    }).returning();
    await db.insert(squadMembers).values({ squadId: squad!.id, userId: key });
    const [match] = await db.insert(matches).values({
      slug: key, squadId: squad!.id, hostId: key, venueId: venue!.id,
      kickoffAt: new Date("2026-09-10T20:00:00Z"), minPlayers: 10,
    }).returning();
    await db.insert(matchPlayers).values({ matchId: match!.id, userId: key, rsvp: "in" });
    await db.insert(events).values({ kind: "test.graph", matchId: match!.id, userId: key });
    return key;
  }

  async function expectGraphSize(size: number) {
    for (const [name, table] of Object.entries({ users, accounts, profiles, venues, squads, squadMembers, matches, matchPlayers, events })) {
      const [row] = await harness.db.select({ count: count() }).from(table);
      expect(row?.count, name).toBe(size);
    }
  }

  async function ledger(db = harness.db) {
    // Db's production driver type differs from this PGlite execute result; retain that
    // adaptation here instead of changing the public harness interface.
    const result = await db.execute(sql`select id, hash, created_at from drizzle.__drizzle_migrations order by id`);
    return (result as unknown as { rows: Record<string, unknown>[] }).rows;
  }

  it("clears every populated table in a related row graph", async () => {
    await seedGraph(harness.db);
    await expectGraphSize(1);
    await harness.reset();
    await expectGraphSize(0);
  });

  it("releases unique values so the same graph can be inserted after reset", async () => {
    const key = await seedGraph(harness.db);
    await expectGraphSize(1);
    await harness.reset();
    await seedGraph(harness.db, key);
    await expectGraphSize(1);
  });

  it("handles repeated empty and populated resets without poisoning the next write", async () => {
    for (let cycle = 0; cycle < 2; cycle += 1) {
      await harness.reset();
      await seedGraph(harness.db);
      await expectGraphSize(1);
      await harness.reset();
      await expectGraphSize(0);
    }
  });

  it("discovers a public table created after an earlier reset", async () => {
    await harness.reset();
    try {
      await harness.db.execute(sql`create table public.sweep_late_table (value text not null)`);
      await harness.db.execute(sql`insert into public.sweep_late_table values ('must disappear')`);
      const rows = async () => (await harness.db.execute(sql`select * from public.sweep_late_table`) as unknown as { rows: unknown[] }).rows;
      expect(await rows()).toHaveLength(1);
      await harness.reset();
      expect(await rows()).toEqual([]);
    } finally {
      await harness.db.execute(sql`drop table if exists public.sweep_late_table`);
    }
  });

  it("restarts an owned identity rather than merely deleting its rows", async () => {
    // Current application PKs are UUIDs. This test-only table makes RESTART IDENTITY observable.
    try {
      await harness.db.execute(sql`create table public.sweep_identity (id integer generated always as identity, value text)`);
      const insert = async () => (await harness.db.execute(sql`insert into public.sweep_identity (value) values ('x') returning id`) as unknown as { rows: { id: number }[] }).rows[0]!.id;
      expect(await insert()).toBe(1);
      expect(await insert()).toBe(2);
      await harness.reset();
      expect(await insert()).toBe(1);
    } finally {
      await harness.db.execute(sql`drop table if exists public.sweep_identity`);
    }
  });

  it("preserves the nonempty migration ledger exactly across resets", async () => {
    const before = await ledger();
    expect(before.length).toBeGreaterThan(0);
    expect(before.every((row) => typeof row.hash === "string" && row.hash.length > 0)).toBe(true);
    await seedGraph(harness.db);
    await harness.reset();
    await harness.reset();
    expect(await ledger()).toEqual(before);
  });

  it("rolls back a failed multi-table graph while preserving an unrelated committed user", async () => {
    const survivor = await seedHost();
    await expect(harness.db.transaction(async (tx) => {
      await seedGraph(tx);
      throw new Error("abandon graph");
    })).rejects.toThrow("abandon graph");
    expect(await harness.db.select().from(users)).toEqual([survivor]);
    for (const table of [accounts, profiles, venues, squads, squadMembers, matches, matchPlayers, events]) {
      expect(await harness.db.select().from(table)).toEqual([]);
    }
  });

  it("retains a committed transaction until reset then clears all its rows", async () => {
    await harness.db.transaction(async (tx) => { await seedGraph(tx); });
    await expectGraphSize(1);
    await harness.reset();
    await expectGraphSize(0);
  });

  it("keeps foreign-key and unique constraints active after reset, with valid controls", async () => {
    await seedGraph(harness.db);
    await harness.reset();
    const missingUser = crypto.randomUUID();
    await expect(harness.db.insert(profiles).values({ userId: missingUser, displayName: "Missing" }))
      .rejects.toMatchObject({ cause: { code: "23503" } });
    const host = await seedHost();
    await expect(harness.db.insert(profiles).values({ userId: host.id, displayName: "Present" }))
      .resolves.toBeDefined();
    const values = { name: "Unique", normalizedHandle: "after-reset", createdBy: host.id };
    await harness.db.insert(squads).values(values);
    await expect(harness.db.insert(squads).values(values)).rejects.toMatchObject({ cause: { code: "23505" } });
    await expect(harness.db.insert(squads).values({ ...values, normalizedHandle: "different" })).resolves.toBeDefined();
  });

  /**
   * Each of these creates one fully migrated extra database beside the shared harness. That stays
   * under Vitest's 5 s default on a quiet machine and crosses it while other full gates share the host
   * (seen 2026-09-16 on the feature tip, unchanged code). They assert lifecycle, not speed.
   */
  it("isolates independent instances and resetting one preserves the other's rows", { timeout: 20_000 }, async () => {
    const other = await createTestDatabase();
    try {
      const host = await seedHost();
      expect(await other.db.select().from(users)).toEqual([]);
      await other.db.insert(users).values({ id: host.id, name: "Other", email: host.email });
      await harness.reset();
      expect(await harness.db.select().from(users)).toEqual([]);
      expect((await other.db.select().from(users)).map((row) => row.name)).toEqual(["Other"]);
    } finally {
      await other.close();
    }
  });

  it("closing one instance leaves another usable and releases the closed client's query path", { timeout: 20_000 }, async () => {
    const other = await createTestDatabase();
    try {
      await other.db.insert(users).values({ id: crypto.randomUUID(), name: "Closing", email: "closing@example.com" });
    } finally {
      await other.close();
    }
    await expect(other.db.select().from(users)).rejects.toThrow();
    const host = await seedHost();
    expect(await harness.db.select().from(users)).toEqual([host]);
  });

  /**
   * This is the only case in the file that creates two fully migrated databases in addition to
   * the shared harness. One complete extra instance stays below Vitest's default timeout; two
   * cross that boundary when the machine is busy, even though the lifecycle assertions pass.
   */
  it("creates a clean migrated replacement after closing a populated instance", async () => {
    const prior = await createTestDatabase();
    let priorLedger: Record<string, unknown>[];
    try {
      await seedGraph(prior.db);
      priorLedger = await ledger(prior.db);
      expect(priorLedger.length).toBeGreaterThan(0);
    } finally {
      await prior.close();
    }
    const replacement = await createTestDatabase();
    try {
      expect(await replacement.db.select().from(users)).toEqual([]);
      expect(await replacement.db.select().from(matches)).toEqual([]);
      expect(await ledger(replacement.db)).toEqual(priorLedger);
      await seedGraph(replacement.db);
      expect(await replacement.db.select().from(matches)).toHaveLength(1);
    } finally {
      await replacement.close();
    }
  }, 30_000);
});
