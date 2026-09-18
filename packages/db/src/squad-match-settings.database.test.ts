import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { PGlite } from "@electric-sql/pglite";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { fileURLToPath } from "node:url";
import { createTestDatabase, type TestDatabase } from "./testing";
import { matches, profiles, squads, users, venues } from "./schema";

describe("item-10 additive settings storage", () => {
  let harness: TestDatabase;
  let homeId: string;
  let awayId: string;
  let userId: string;
  let venueId: string;
  const acceptedAt = new Date("2026-09-13T12:00:00.000Z");

  beforeAll(async () => { harness = await createTestDatabase(); });
  afterAll(async () => { await harness?.close(); });
  beforeEach(async () => {
    await harness.reset();
    userId = crypto.randomUUID();
    await harness.db.insert(users).values({ id: userId, name: "Settings host", email: `${userId}@example.com` });
    await harness.db.insert(profiles).values({ userId, displayName: "Settings host" });
    const [venue] = await harness.db.insert(venues).values({ name: "Settings pitch", area: "Test", lat: 42.9, lng: -85.6 }).returning();
    const sides = await harness.db.insert(squads).values([
      { name: "Home", normalizedHandle: `home-${userId}`, createdBy: userId },
      { name: "Away", normalizedHandle: `away-${userId}`, createdBy: userId },
    ]).returning();
    const home = sides[0];
    const away = sides[1];
    if (!venue || !home || !away) throw new Error("Settings fixture parents missing");
    venueId = venue.id;
    homeId = home.id;
    awayId = away.id;
  });

  async function insert(values: Partial<typeof matches.$inferInsert> = {}) {
    const [row] = await harness.db.insert(matches).values({ slug: crypto.randomUUID(), squadId: homeId,
      hostId: userId, venueId, kickoffAt: new Date("2026-10-01T20:00:00.000Z"), minPlayers: 10, ...values }).returning();
    if (!row) throw new Error("Settings match missing");
    return row;
  }
  const checkFailure = { cause: { code: "23514" } };
  const settings = () => ({ awaySquadId: awayId, homeMinPlayers: 5, homeSharesLineup: true, awaySharesLineup: true });

  it("upgrades populated pre-item-10 state without inventing side commitments or modifying assignments", async () => {
    const client = new PGlite();
    try {
      const migrations = readMigrationFiles({ migrationsFolder: fileURLToPath(new URL("../migrations", import.meta.url)) });
      // Item 10's boundary is 0019 (settings) then 0020 (lineup view). Later migrations append after it,
      // so select those two by index and prove their identity, rather than assuming they end the set.
      const last = migrations[19];
      const lineupView = migrations[20];
      if (!last?.sql.join("").includes("home_min_players") || !lineupView?.sql.join("").includes("lineup_preferences")) {
        throw new Error("Review this upgrade witness: item 10's migrations are no longer at 0019/0020");
      }
      for (const migration of migrations.slice(0, 19)) for (const statement of migration.sql) await client.exec(statement);
      const ids = Array.from({ length: 7 }, () => crypto.randomUUID());
      const [host, home, away, venue, ordinary, pending, accepted] = ids;
      if (!host || !home || !away || !venue || !ordinary || !pending || !accepted) throw new Error("Upgrade IDs missing");
      await client.query("insert into users (id, name, email) values ($1, 'Upgrade host', $2)", [host, `${host}@example.com`]);
      await client.query("insert into profiles (user_id, display_name) values ($1, 'Upgrade host')", [host]);
      await client.query("insert into squads (id, name, normalized_handle, created_by) values ($1, 'Home', 'upgrade-home', $3), ($2, 'Away', 'upgrade-away', $3)", [home, away, host]);
      await client.query("insert into venues (id, name, area, lat, lng) values ($1, 'Upgrade pitch', 'Test', 42.9, -85.6)", [venue]);
      for (const [id, opponent, consent] of [
        [ordinary, null, null], [pending, away, null], [accepted, away, acceptedAt.toISOString()],
      ]) await client.query("insert into matches (id, slug, squad_id, away_squad_id, away_squad_accepted_at, host_id, venue_id, kickoff_at, min_players, lineup_revision) values ($1, $7, $2, $3, $4, $5, $6, '2026-10-01T20:00:00Z', 10, 4)", [id, home, opponent, consent, host, venue, id]);
      await client.query("insert into match_players (match_id, squad_id, user_id, rsvp, team, lineup_position, lineup_ordinal) values ($1, $2, $3, 'in', 'a', 'gk', 1)", [accepted, home, host]);
      const before = await client.query("select id, min_players, lineup_revision, away_squad_id, away_squad_accepted_at from matches order by id");
      const assignments = await client.query("select id, squad_id, team, lineup_position, lineup_ordinal from match_players");
      expect(before.rows).toHaveLength(3);
      expect(assignments.rows).toHaveLength(1);
      for (const statement of last.sql) await client.exec(statement);
      for (const statement of lineupView.sql) await client.exec(statement);
      expect((await client.query("select id, min_players, lineup_revision, away_squad_id, away_squad_accepted_at from matches order by id")).rows).toEqual(before.rows);
      expect((await client.query("select id, squad_id, team, lineup_position, lineup_ordinal from match_players")).rows).toEqual(assignments.rows);
      const upgraded = await client.query("select home_min_players, away_min_players, home_shares_lineup, away_shares_lineup, home_lineup_source, away_lineup_source, squad_settings_revision from matches");
      expect(upgraded.rows).toEqual(Array.from({ length: 3 }, () => ({ home_min_players: null, away_min_players: null,
        home_shares_lineup: null, away_shares_lineup: null, home_lineup_source: null, away_lineup_source: null, squad_settings_revision: 0 })));
      expect((await client.query("select lineup_view_mode, lineup_view_revision from profiles")).rows)
        .toEqual([{ lineup_view_mode: "both", lineup_view_revision: 0 }]);
    } finally { await client.close(); }
  });

  it("keeps nullable decision columns and a non-null zero revision in the applied migration", async () => {
    const result = await harness.db.execute(sql`
      select column_name, is_nullable, column_default from information_schema.columns
      where table_schema = 'public' and table_name = 'matches' and column_name in (
        'home_min_players', 'away_min_players', 'home_shares_lineup', 'away_shares_lineup',
        'home_lineup_source', 'away_lineup_source', 'squad_settings_revision') order by column_name
    `) as unknown as { rows: Array<{ column_name: string; is_nullable: string; column_default: string | null }> };
    expect(result.rows).toEqual([
      { column_name: "away_lineup_source", is_nullable: "YES", column_default: null },
      { column_name: "away_min_players", is_nullable: "YES", column_default: null },
      { column_name: "away_shares_lineup", is_nullable: "YES", column_default: null },
      { column_name: "home_lineup_source", is_nullable: "YES", column_default: null },
      { column_name: "home_min_players", is_nullable: "YES", column_default: null },
      { column_name: "home_shares_lineup", is_nullable: "YES", column_default: null },
      { column_name: "squad_settings_revision", is_nullable: "NO", column_default: "0" },
    ]);
  });
  it("does not guess settings for ordinary, pending legacy or accepted legacy rows", async () => {
    for (const values of [{}, { awaySquadId: awayId }, { awaySquadId: awayId, awaySquadAcceptedAt: acceptedAt }]) {
      expect(await insert(values)).toMatchObject({ homeMinPlayers: null, awayMinPlayers: null,
        homeSharesLineup: null, awaySharesLineup: null, homeLineupSource: null, awayLineupSource: null,
        squadSettingsRevision: 0, minPlayers: 10 });
    }
  });
  it("allows explicit pending settings and both independent sharing decisions", async () => {
    for (const homeSharesLineup of [true, false]) for (const awaySharesLineup of [true, false]) {
      expect(await insert({ ...settings(), homeSharesLineup, awaySharesLineup })).toMatchObject({
        homeMinPlayers: 5, awayMinPlayers: null, homeSharesLineup, awaySharesLineup, awaySquadAcceptedAt: null });
    }
  });
  it("requires an opponent, home threshold and both explicit sharing values", async () => {
    for (const values of [
      { ...settings(), awaySquadId: null }, { ...settings(), homeMinPlayers: null },
      { ...settings(), homeSharesLineup: null }, { ...settings(), awaySharesLineup: null },
      { awaySquadId: awayId, awayMinPlayers: 2 },
    ]) await expect(insert(values)).rejects.toMatchObject(checkFailure);
  });
  it("accepts either side's 2/30 boundaries without inventing a capacity constraint", async () => {
    for (const homeMinPlayers of [2, 30]) for (const awayMinPlayers of [2, 30]) {
      expect(await insert({ ...settings(), homeMinPlayers, awayMinPlayers, awaySquadAcceptedAt: acceptedAt,
        minPlayers: homeMinPlayers + awayMinPlayers })).toMatchObject({ homeMinPlayers, awayMinPlayers });
    }
  });
  it("rejects out-of-range thresholds independently on home and away", async () => {
    for (const value of [1, 31]) {
      await expect(insert({ ...settings(), homeMinPlayers: value })).rejects.toMatchObject(checkFailure);
      await expect(insert({ ...settings(), awayMinPlayers: value, awaySquadAcceptedAt: acceptedAt })).rejects.toMatchObject(checkFailure);
    }
  });
  it("requires away consent and away threshold together rather than permitting partial acceptance", async () => {
    await expect(insert({ ...settings(), awaySquadAcceptedAt: acceptedAt })).rejects.toMatchObject(checkFailure);
    await expect(insert({ ...settings(), awayMinPlayers: 2 })).rejects.toMatchObject(checkFailure);
    const pending = await insert(settings());
    await expect(harness.db.update(matches).set({ awaySquadAcceptedAt: acceptedAt }).where(eq(matches.id, pending.id)))
      .rejects.toMatchObject(checkFailure);
    await expect(harness.db.update(matches).set({ awaySquadAcceptedAt: acceptedAt, awayMinPlayers: 2, minPlayers: 7 })
      .where(eq(matches.id, pending.id)).returning()).resolves.toMatchObject([{ awayMinPlayers: 2, minPlayers: 7 }]);
  });
  it("keeps generated/manual provenance independent and validates each side", async () => {
    expect(await insert({ ...settings(), homeLineupSource: "manual", awayLineupSource: "generated" }))
      .toMatchObject({ homeLineupSource: "manual", awayLineupSource: "generated" });
    const valid = await insert({ ...settings(), homeLineupSource: "generated", awayLineupSource: "manual" });
    await expect(harness.db.execute(sql`update matches set home_lineup_source = 'invented' where id = ${valid.id}`))
      .rejects.toMatchObject(checkFailure);
    await expect(harness.db.execute(sql`update matches set away_lineup_source = 'invented' where id = ${valid.id}`))
      .rejects.toMatchObject(checkFailure);
    await expect(insert({ homeLineupSource: "manual" })).rejects.toMatchObject(checkFailure);
  });
  it("keeps settings revision nonnegative and separate from lineup revision", async () => {
    await expect(insert({ ...settings(), squadSettingsRevision: -1 })).rejects.toMatchObject(checkFailure);
    expect(await insert({ ...settings(), squadSettingsRevision: 3, lineupRevision: 8 }))
      .toMatchObject({ squadSettingsRevision: 3, lineupRevision: 8 });
  });
  it("defaults private account view to both/zero and accepts ours without touching public identity", async () => {
    const [initial] = await harness.db.select().from(profiles).where(eq(profiles.userId, userId));
    expect(initial).toMatchObject({ lineupViewMode: "both", lineupViewRevision: 0, displayName: "Settings host" });
    await harness.db.update(profiles).set({ lineupViewMode: "ours", lineupViewRevision: 1 }).where(eq(profiles.userId, userId));
    expect(await harness.db.select().from(profiles).where(eq(profiles.userId, userId)))
      .toMatchObject([{ lineupViewMode: "ours", lineupViewRevision: 1, displayName: "Settings host" }]);
    await expect(harness.db.execute(sql`update profiles set lineup_view_mode = 'invented' where user_id = ${userId}`))
      .rejects.toMatchObject(checkFailure);
    await expect(harness.db.update(profiles).set({ lineupViewRevision: -1 }).where(eq(profiles.userId, userId)))
      .rejects.toMatchObject(checkFailure);
  });
});
