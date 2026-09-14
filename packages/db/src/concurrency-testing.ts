import EmbeddedPostgres from "embedded-postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

import * as schema from "./schema";
import type { Db } from "./index";

export type ConcurrentTestClient = {
  db: Db;
  sql: ReturnType<typeof postgres>;
};

export type ConcurrentTestDatabase = {
  client: () => ConcurrentTestClient;
  reset: () => Promise<void>;
  close: () => Promise<void>;
};

const MIGRATIONS_FOLDER = fileURLToPath(new URL("../migrations", import.meta.url));

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        server.close();
        reject(new Error("Could not allocate a PostgreSQL test port"));
        return;
      }
      server.close((error) => error ? reject(error) : resolve(address.port));
    });
  });
}

/**
 * Starts one disposable local PostgreSQL cluster for tests whose evidence depends on real
 * concurrent backends. This is deliberately separate from the PGlite harness: callers receive
 * independent production-driver clients, while fast and database projects keep their existing
 * setup and lifecycle.
 */
export async function createConcurrentTestDatabase(): Promise<ConcurrentTestDatabase> {
  const databaseDir = await mkdtemp(join(tmpdir(), "campus-ball-postgres-"));
  const port = await freePort();
  const server = new EmbeddedPostgres({
    databaseDir,
    port,
    user: "postgres",
    password: "password",
    persistent: false,
    onLog: () => {},
    onError: (message) => process.stderr.write(`${String(message)}\n`),
  });
  const clients = new Set<ReturnType<typeof postgres>>();
  let started = false;
  let closed = false;

  try {
    await server.initialise();
    await server.start();
    started = true;
    const migrationClient = postgres(
      `postgres://postgres:password@127.0.0.1:${port}/postgres`,
      { max: 1, prepare: false },
    );
    try {
      await migrate(drizzle(migrationClient, { schema }), { migrationsFolder: MIGRATIONS_FOLDER });
    } finally {
      await migrationClient.end();
    }
  } catch (error) {
    if (started) await server.stop().catch(() => {});
    await rm(databaseDir, { recursive: true, force: true });
    throw error;
  }

  const connectionString = `postgres://postgres:password@127.0.0.1:${port}/postgres`;
  return {
    client() {
      if (closed) throw new Error("Concurrent test database is closed");
      const sql = postgres(connectionString, { max: 1, prepare: false });
      clients.add(sql);
      return { db: drizzle(sql, { schema }) as Db, sql };
    },
    async reset() {
      const sql = postgres(connectionString, { max: 1, prepare: false });
      try {
        const tables = await sql<{ tablename: string }[]>`
          select tablename from pg_tables where schemaname = 'public'
        `;
        const names = tables.map((row) => `"public"."${row.tablename.replaceAll('"', '""')}"`);
        if (names.length > 0) {
          await sql.unsafe(`truncate ${names.join(", ")} restart identity cascade`);
        }
      } finally {
        await sql.end();
      }
    },
    async close() {
      if (closed) return;
      closed = true;
      await Promise.allSettled([...clients].map((client) => client.end()));
      try {
        await server.stop();
      } finally {
        await rm(databaseDir, { recursive: true, force: true });
      }
    },
  };
}
