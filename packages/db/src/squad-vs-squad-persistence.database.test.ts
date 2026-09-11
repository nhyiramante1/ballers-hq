import { readFile } from "node:fs/promises";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";

import { createTestDatabase, type TestDatabase } from "./testing";
import { matches, matchPlayers, squads, users, venues } from "./schema";

/**
 * Slice 1 runs migrations only in this disposable PGlite instance. The mutation boundary is
 * deliberate: removing either FK, the response check, either index, or any one of the four
 * ADD COLUMN statements makes a distinct assertion below fail.
 */
describe("squad-vs-squad persistence migration", () => {
  let harness: TestDatabase;

  beforeAll(async () => {
    harness = await createTestDatabase();
  });

  beforeEach(async () => {
    await harness.reset();
  });

  afterAll(async () => {
    await harness.close();
  });

  async function seedParents() {
    const userId = crypto.randomUUID();
    await harness.db.insert(users).values({
      id: userId,
      name: "Slice host",
      email: `${userId}@example.com`,
    });
    const [venue] = await harness.db.insert(venues).values({
      name: "Slice pitch",
      area: "Test",
      lat: 42.9,
      lng: -85.6,
    }).returning();
    const [home, away] = await harness.db.insert(squads).values([
      { name: "Home", normalizedHandle: `home-${userId}`, createdBy: userId },
      { name: "Away", normalizedHandle: `away-${userId}`, createdBy: userId },
    ]).returning();
    return { userId, venue: venue!, home: home!, away: away! };
  }

  async function insertMatch(
    parents: Awaited<ReturnType<typeof seedParents>>,
    values: Partial<typeof matches.$inferInsert> = {},
  ) {
    const [match] = await harness.db.insert(matches).values({
      slug: `slice-${crypto.randomUUID()}`,
      squadId: parents.home.id,
      hostId: parents.userId,
      venueId: parents.venue.id,
      kickoffAt: new Date("2026-10-01T20:00:00.000Z"),
      minPlayers: 10,
      ...values,
    }).returning();
    return match!;
  }

  it("adds exactly four nullable columns and leaves ordinary rows null", async () => {
    const result = await harness.db.execute(sql`
      select table_name, column_name, is_nullable, data_type
      from information_schema.columns
      where (table_name = 'matches' and column_name in (
        'away_squad_id', 'away_squad_accepted_at', 'away_squad_declined_at'
      )) or (table_name = 'match_players' and column_name = 'squad_id')
      order by table_name, column_name
    `) as unknown as { rows: Array<Record<string, string>> };

    expect(result.rows).toEqual([
      { table_name: "match_players", column_name: "squad_id", is_nullable: "YES", data_type: "uuid" },
      { table_name: "matches", column_name: "away_squad_accepted_at", is_nullable: "YES", data_type: "timestamp with time zone" },
      { table_name: "matches", column_name: "away_squad_declined_at", is_nullable: "YES", data_type: "timestamp with time zone" },
      { table_name: "matches", column_name: "away_squad_id", is_nullable: "YES", data_type: "uuid" },
    ]);

    const parents = await seedParents();
    const match = await insertMatch(parents);
    await harness.db.insert(matchPlayers).values({
      matchId: match.id,
      userId: parents.userId,
      rsvp: "in",
    });
    expect(await harness.db.select({
      awaySquadId: matches.awaySquadId,
      acceptedAt: matches.awaySquadAcceptedAt,
      declinedAt: matches.awaySquadDeclinedAt,
    }).from(matches).where(eq(matches.id, match.id))).toEqual([
      { awaySquadId: null, acceptedAt: null, declinedAt: null },
    ]);
    expect(await harness.db.select({ squadId: matchPlayers.squadId }).from(matchPlayers))
      .toEqual([{ squadId: null }]);
  });

  it("contains no backfill, default, or not-null rewrite", async () => {
    const migration = await readFile(
      new URL("../migrations/0018_squad_vs_squad_persistence.sql", import.meta.url),
      "utf8",
    );
    expect(migration.match(/ADD COLUMN/g)).toHaveLength(4);
    expect(migration).not.toMatch(/^\s*UPDATE\b|SET NOT NULL|SET DEFAULT/im);
  });

  it("enforces both new squad foreign keys with valid controls", async () => {
    const parents = await seedParents();
    const missing = crypto.randomUUID();
    await expect(insertMatch(parents, { awaySquadId: missing }))
      .rejects.toMatchObject({ cause: { code: "23503" } });

    const match = await insertMatch(parents, { awaySquadId: parents.away.id });
    await expect(harness.db.insert(matchPlayers).values({
      matchId: match.id,
      squadId: missing,
      userId: parents.userId,
      rsvp: "in",
    })).rejects.toMatchObject({ cause: { code: "23503" } });
    await expect(harness.db.insert(matchPlayers).values({
      matchId: match.id,
      squadId: parents.home.id,
      userId: parents.userId,
      rsvp: "in",
    })).resolves.toBeDefined();
  });

  it("rejects two invitation decisions while allowing each single decision", async () => {
    const parents = await seedParents();
    const at = new Date("2026-09-11T12:00:00.000Z");
    await expect(insertMatch(parents, {
      awaySquadId: parents.away.id,
      awaySquadAcceptedAt: at,
      awaySquadDeclinedAt: at,
    })).rejects.toMatchObject({ cause: { code: "23514" } });

    await expect(insertMatch(parents, {
      awaySquadId: parents.away.id,
      awaySquadAcceptedAt: at,
    })).resolves.toMatchObject({ awaySquadAcceptedAt: at, awaySquadDeclinedAt: null });
    await expect(insertMatch(parents, {
      awaySquadId: parents.away.id,
      awaySquadDeclinedAt: at,
    })).resolves.toMatchObject({ awaySquadAcceptedAt: null, awaySquadDeclinedAt: at });
  });

  it("creates the two lookup indexes used by later visibility and roster slices", async () => {
    const result = await harness.db.execute(sql`
      select
        index_class.relname as index_name,
        string_agg(attribute.attname, ',' order by index_key.ordinality) as indexed_columns
      from pg_class index_class
      join pg_index index_metadata on index_metadata.indexrelid = index_class.oid
      cross join lateral unnest(index_metadata.indkey) with ordinality
        as index_key(attribute_number, ordinality)
      join pg_attribute attribute
        on attribute.attrelid = index_metadata.indrelid
        and attribute.attnum = index_key.attribute_number
      where index_class.relname in (
        'matches_away_squad_idx', 'match_players_match_squad_idx'
      )
      group by index_class.relname
      order by index_class.relname
    `) as unknown as {
      rows: Array<{ index_name: string; indexed_columns: string }>;
    };
    expect(result.rows).toEqual([
      {
        index_name: "match_players_match_squad_idx",
        indexed_columns: "match_id,squad_id",
      },
      {
        index_name: "matches_away_squad_idx",
        indexed_columns: "away_squad_id",
      },
    ]);
  });
});
