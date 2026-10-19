import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "./schema";
import type { Db } from "./index";

/**
 * A real Postgres, in this process, for tests that must exercise SQL rather than a fake.
 *
 * **Why this exists.** `apps/web/src/server` had no database-backed harness at all. The one
 * thing resembling it is a hand-scripted fake `Db` local to `attendance.test.ts`, and CB-14
 * part 1 shipped its only write untested because writing a second fake was the alternative.
 * That is a trade this repo has already lost once: `server/qstash/**` had never run against
 * the real service, its mocks agreed with every mistake for months, and the night it finally
 * ran, three vacuous tests surfaced in that single module. A leave transaction or a
 * duplicate-delivery guard verified only against a fake we wrote ourselves is the same trap
 * with attendance rows inside it.
 *
 * **The migrations are applied, not the schema pushed.** `migrate` replays
 * `packages/db/migrations` exactly as production received them, so a test sees the constraints
 * that actually exist — `matches.squad_id NOT NULL`, the `squads_normalized_handle_unique`
 * index, the foreign keys. Pushing `schema.ts` directly would test the schema we *meant* to
 * ship and silently skip whether the migration achieving it is correct, which is the half
 * that took production down at 00:49Z on 2026-08-16.
 *
 * **The cast is the one compromise and it is deliberately in exactly one place.** `Db` is
 * `drizzle-orm/postgres-js`'s type and this is `drizzle-orm/pglite`'s; the two share the
 * whole pg-core query builder at runtime but are separate types at compile time. Casting
 * here rather than widening `Db` keeps production's type honest — nothing in the app is told
 * it might be talking to PGlite. If a caller ever uses a postgres-js-only API, this fails
 * loudly at runtime in the test rather than passing and diverging from production.
 */
export type TestDatabase = {
  db: Db;
  /** Truncates every table, so one instance can serve a whole file without leaking state. */
  reset: () => Promise<void>;
  close: () => Promise<void>;
};

const MIGRATIONS_FOLDER = new URL("../migrations", import.meta.url).pathname.replace(
  // `new URL(...).pathname` on Windows yields `/C:/...`, which fs rejects.
  /^\/([A-Za-z]:)/,
  "$1",
);

export async function createTestDatabase(): Promise<TestDatabase> {
  const client = new PGlite();
  const db = drizzle(client, { schema, casing: "snake_case" });
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  // Temporary test bridge for the migration number the release owner will assign.
  await client.exec("alter table matches add column if not exists organizer_offer_user_id uuid references users(id)");
  /**
   * #273's "on my way". Bridged rather than migrated because WORKPLAN §5 reserves the migration
   * number for the merge seat — Claude New must not pick `0040` — and the owner applies it as a
   * separate reviewed step. The constraint is included so the tests exercise the real rule and
   * not a laxer version of it; if the assigned migration ever disagrees with these three lines,
   * the tests were passing against a schema production does not have, which is the whole failure
   * this bridge is a stand-in for.
   */
  await client.exec(
    "alter table match_players add column if not exists on_my_way_at timestamptz, " +
    "add column if not exists on_my_way_eta_min integer",
  );
  await client.exec(
    "alter table match_players drop constraint if exists match_players_on_my_way_complete, " +
    "add constraint match_players_on_my_way_complete check " +
    "((on_my_way_at is null and on_my_way_eta_min is null) or " +
    "(on_my_way_at is not null and on_my_way_eta_min in (5, 10, 20)))",
  );
  return {
    db: db as unknown as Db,
    async reset() {
      /**
       * Discovered from the catalogue rather than listed here.
       *
       * A hardcoded table list is a second copy of the schema that rots silently: add a
       * table, forget this line, and state leaks between tests as a failure that looks like
       * a bug in whatever ran second. `drizzle.__drizzle_migrations` is excluded because
       * truncating it would make the migration state disagree with the tables that exist.
       */
      const tables = await client.query<{ tablename: string }>(
        "select tablename from pg_tables where schemaname = 'public'",
      );
      const names = tables.rows.map((row) => `"public"."${row.tablename}"`);
      if (names.length === 0) return;
      await client.exec(`truncate ${names.join(", ")} restart identity cascade`);
    },
    async close() {
      await client.close();
    },
  };
}
