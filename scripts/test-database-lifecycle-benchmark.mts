import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { performance } from "node:perf_hooks";

import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";

import * as schema from "../packages/db/src/schema.ts";
import { users } from "../packages/db/src/schema.ts";
import { createTestDatabase } from "../packages/db/src/testing.ts";

function positiveInteger(name: string, fallback: number): number {
  const prefix = `--${name}=`;
  const raw = process.argv.find((argument) => argument.startsWith(prefix))?.slice(prefix.length);
  if (raw === undefined) return fallback;

  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${name} must be a positive integer`);
  }
  return value;
}

function git(...arguments_: string[]): string {
  return execFileSync("git", arguments_, { encoding: "utf8" }).trim();
}

const sourceCommit = git("rev-parse", "HEAD");
const dirtyPaths = git("status", "--porcelain=v1", "--untracked-files=normal")
  .split(/\r?\n/u)
  .filter(Boolean);
if (dirtyPaths.length > 0) {
  throw new Error(`benchmark worktree must be clean; found: ${dirtyPaths.join(", ")}`);
}

function summary(values: number[]) {
  const sorted = [...values].sort((left, right) => left - right);
  return {
    minimumMs: sorted[0],
    medianMs: sorted[Math.floor(sorted.length / 2)],
    maximumMs: sorted.at(-1),
  };
}

async function measure(operation: () => Promise<void>): Promise<number> {
  const started = performance.now();
  await operation();
  return Number((performance.now() - started).toFixed(3));
}

const samples = positiveInteger("samples", 5);
const resetIterations = positiveInteger("reset-iterations", 10);
const catalogueIterations = positiveInteger("catalogue-iterations", 50);
const creationMs: number[] = [];
const emptyResetMs: number[] = [];
const dirtyResetMs: number[] = [];
const closeMs: number[] = [];

for (let sample = 0; sample < samples; sample += 1) {
  let harness: Awaited<ReturnType<typeof createTestDatabase>> | undefined;
  creationMs.push(await measure(async () => {
    harness = await createTestDatabase();
  }));

  if (!harness) throw new Error("database harness was not created");
  const activeHarness = harness;

  for (let iteration = 0; iteration < resetIterations; iteration += 1) {
    emptyResetMs.push(await measure(() => activeHarness.reset()));

    await activeHarness.db.insert(users).values({
      id: randomUUID(),
      name: "Lifecycle benchmark",
      email: `lifecycle-${randomUUID()}@example.com`,
      emailVerified: false,
    });
    dirtyResetMs.push(await measure(() => activeHarness.reset()));
  }

  closeMs.push(await measure(() => activeHarness.close()));
}

// This duplicates the two statements inside reset only to price their separate contributions.
// It is benchmark instrumentation, not an alternate harness implementation.
const migrationsFolder = new URL("../packages/db/migrations", import.meta.url).pathname.replace(
  /^\/([A-Za-z]:)/,
  "$1",
);
const probeClient = new PGlite();
const probeDb = drizzle(probeClient, { schema, casing: "snake_case" });
await migrate(probeDb, { migrationsFolder });

const catalogueQueryMs: number[] = [];
const cachedTruncateMs: number[] = [];
let catalogueTableNames: string[] = [];
for (let iteration = 0; iteration < catalogueIterations; iteration += 1) {
  let names: string[] = [];
  catalogueQueryMs.push(await measure(async () => {
    const tables = await probeClient.query<{ tablename: string }>(
      "select tablename from pg_tables where schemaname = 'public'",
    );
    names = tables.rows.map((row) => `"public"."${row.tablename}"`);
    if (iteration === 0) catalogueTableNames = tables.rows.map((row) => row.tablename).sort();
  }));
  cachedTruncateMs.push(await measure(async () => {
    await probeClient.exec(`truncate ${names.join(", ")} restart identity cascade`);
  }));
}
await probeClient.close();

console.log(JSON.stringify({
  toolSource: {
    commit: sourceCommit,
    relativePath: "scripts/test-database-lifecycle-benchmark.mts",
  },
  measuredTestState: {
    commit: sourceCommit,
    worktree: process.cwd(),
    harnessRelativePath: "packages/db/src/testing.ts",
    schemaRelativePath: "packages/db/src/schema.ts",
    migrationsRelativePath: "packages/db/migrations",
  },
  samples,
  resetIterations,
  catalogueIterations,
  creationMs,
  emptyResetMs,
  dirtyResetMs,
  closeMs,
  catalogueQueryMs,
  cachedTruncateMs,
  catalogueTableNames,
  summary: {
    creation: summary(creationMs),
    emptyReset: summary(emptyResetMs),
    dirtyReset: summary(dirtyResetMs),
    close: summary(closeMs),
    catalogueQuery: summary(catalogueQueryMs),
    cachedTruncate: summary(cachedTruncateMs),
  },
}, null, 2));
