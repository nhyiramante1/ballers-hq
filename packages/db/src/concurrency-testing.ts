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

type EmbeddedServer = Pick<EmbeddedPostgres, "initialise" | "start" | "stop">;
type SqlClient = ReturnType<typeof postgres>;

export type ConcurrentTestDependencies = {
  createTempDirectory: () => Promise<string>;
  allocatePort: () => Promise<number>;
  createServer: (databaseDir: string, port: number) => EmbeddedServer;
  connect: (connectionString: string) => SqlClient;
  applyMigrations: (client: SqlClient) => Promise<void>;
  removeTempDirectory: (databaseDir: string) => Promise<void>;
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

const DEFAULT_DEPENDENCIES: ConcurrentTestDependencies = {
  createTempDirectory: () => mkdtemp(join(tmpdir(), "campus-ball-postgres-")),
  allocatePort: freePort,
  createServer: (databaseDir, port) => new EmbeddedPostgres({
    databaseDir,
    port,
    user: "postgres",
    password: "password",
    persistent: false,
    onLog: () => {},
    onError: (message) => process.stderr.write(`${String(message)}\n`),
  }),
  connect: (connectionString) => postgres(connectionString, { max: 1, prepare: false }),
  applyMigrations: async (client) => {
    await migrate(drizzle(client, { schema }), { migrationsFolder: MIGRATIONS_FOLDER });
    // Review-only bridge: the merge seat replaces this with the generated app-mode
    // migration before integration. The concurrent harness does not use `testing.ts`.
    await client.unsafe(`
      alter table "profiles"
        add column if not exists "app_mode" text not null default 'playing'
    `);
    await client`alter table matches add column if not exists organizer_offer_user_id uuid references users(id)`;
  },
  removeTempDirectory: (databaseDir) => rm(databaseDir, { recursive: true, force: true }),
};

async function cleanupOwnedResources(args: {
  clients: Set<SqlClient>;
  server?: EmbeddedServer;
  databaseDir?: string;
  removeTempDirectory: (databaseDir: string) => Promise<void>;
}): Promise<unknown[]> {
  const errors: unknown[] = [];
  const clientResults = await Promise.allSettled([...args.clients].map((client) => client.end()));
  for (const result of clientResults) {
    if (result.status === "rejected") errors.push(result.reason);
  }
  args.clients.clear();
  if (args.server) {
    try {
      await args.server.stop();
    } catch (error) {
      errors.push(error);
    }
  }
  if (args.databaseDir) {
    try {
      await args.removeTempDirectory(args.databaseDir);
    } catch (error) {
      errors.push(error);
    }
  }
  return errors;
}

function errorWithCleanup(primary: unknown, cleanupErrors: unknown[], action: string): unknown {
  if (cleanupErrors.length === 0) return primary;
  return new AggregateError(
    [primary, ...cleanupErrors],
    `${action} failed and cleanup also reported ${cleanupErrors.length} error(s)`,
    { cause: primary },
  );
}

/**
 * Starts one disposable local PostgreSQL cluster for tests whose evidence depends on real
 * concurrent backends. This is deliberately separate from the PGlite harness: callers receive
 * independent production-driver clients, while fast and database projects keep their existing
 * setup and lifecycle.
 */
export async function createConcurrentTestDatabase(
  dependencyOverrides: Partial<ConcurrentTestDependencies> = {},
): Promise<ConcurrentTestDatabase> {
  const dependencies = { ...DEFAULT_DEPENDENCIES, ...dependencyOverrides };
  const clients = new Set<SqlClient>();
  let databaseDir: string | undefined;
  let server: EmbeddedServer | undefined;
  let connectionString: string | undefined;
  let closed = false;

  try {
    databaseDir = await dependencies.createTempDirectory();
    const port = await dependencies.allocatePort();
    server = dependencies.createServer(databaseDir, port);
    await server.initialise();
    await server.start();
    connectionString = `postgres://postgres:password@127.0.0.1:${port}/postgres`;
    const migrationClient = dependencies.connect(connectionString);
    clients.add(migrationClient);
    await dependencies.applyMigrations(migrationClient);
    await migrationClient.end();
    clients.delete(migrationClient);
  } catch (primaryError) {
    const cleanupErrors = await cleanupOwnedResources({
      clients,
      server,
      databaseDir,
      removeTempDirectory: dependencies.removeTempDirectory,
    });
    throw errorWithCleanup(primaryError, cleanupErrors, "Concurrent test database setup");
  }

  if (!databaseDir || !server || !connectionString) {
    const primaryError = new Error("Concurrent test database setup completed without its owned resources");
    const cleanupErrors = await cleanupOwnedResources({
      clients,
      server,
      databaseDir,
      removeTempDirectory: dependencies.removeTempDirectory,
    });
    throw errorWithCleanup(primaryError, cleanupErrors, "Concurrent test database setup");
  }
  return {
    client() {
      if (closed) throw new Error("Concurrent test database is closed");
      const sql = dependencies.connect(connectionString);
      clients.add(sql);
      return { db: drizzle(sql, { schema }) as Db, sql };
    },
    async reset() {
      if (closed) throw new Error("Concurrent test database is closed");
      const sql = dependencies.connect(connectionString);
      clients.add(sql);
      let primaryError: unknown;
      let failed = false;
      try {
        const tables = await sql<{ tablename: string }[]>`
          select tablename from pg_tables where schemaname = 'public'
        `;
        const names = tables.map((row) => `"public"."${row.tablename.replaceAll('"', '""')}"`);
        if (names.length > 0) {
          await sql.unsafe(`truncate ${names.join(", ")} restart identity cascade`);
        }
      } catch (error) {
        failed = true;
        primaryError = error;
      }
      const cleanupErrors: unknown[] = [];
      let clientClosed = false;
      try {
        await sql.end();
        clientClosed = true;
      } catch (error) {
        cleanupErrors.push(error);
      }
      if (clientClosed) clients.delete(sql);
      if (failed) throw errorWithCleanup(primaryError, cleanupErrors, "Concurrent test database reset");
      if (cleanupErrors.length > 0) throw cleanupErrors[0];
    },
    async close() {
      if (closed) return;
      closed = true;
      const cleanupErrors = await cleanupOwnedResources({
        clients,
        server,
        databaseDir,
        removeTempDirectory: dependencies.removeTempDirectory,
      });
      if (cleanupErrors.length === 1) throw cleanupErrors[0];
      if (cleanupErrors.length > 1) {
        throw new AggregateError(cleanupErrors, "Concurrent test database cleanup failed");
      }
    },
  };
}
