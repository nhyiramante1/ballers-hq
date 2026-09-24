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

/**
 * Review-only bridge for the columns this seat is authorised to name but not migrate.
 * The merge seat replaces this with one generated additive migration before integration.
 */
const APP_MODE_TEST_SCHEMA_SQL = `
  alter table "profiles"
    add column if not exists "app_mode" text not null default 'playing';
  alter table "push_tokens"
    add column if not exists "client_build" text;
  create table if not exists "pending_mode_notifications" (
    "id" uuid primary key default gen_random_uuid(),
    "user_id" uuid not null references "users"("id") on delete cascade,
    "mode" text not null,
    "match_id" uuid references "matches"("id") on delete set null,
    "title" text not null,
    "body" text not null,
    "slug" text not null,
    "created_at" timestamptz not null default now(),
    constraint "pending_mode_notifications_mode"
      check ("mode" in ('playing', 'organizing'))
  );
  create index if not exists "pending_mode_notifications_user_mode_idx"
    on "pending_mode_notifications" ("user_id", "mode", "created_at");
`;

export async function createTestDatabase(): Promise<TestDatabase> {
  const client = new PGlite();
  const db = drizzle(client, { schema, casing: "snake_case" });
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  /**
   * Organiser slice 1 deliberately does not own a migration. The merge seat generates the
   * additive production migration after review; keep this temporary test bootstrap beside the
   * harness (not in migrations) so the branch can still run database evidence against its schema.
   */
  await client.exec(APP_MODE_TEST_SCHEMA_SQL);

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
