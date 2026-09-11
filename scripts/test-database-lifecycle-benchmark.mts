import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { count } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "../packages/db/src/schema.ts";
import { createTestDatabase, type TestDatabase } from "../packages/db/src/testing.ts";
import {
  argument,
  assertClean,
  assertEvidenceOutputOutsideWorktree,
  errorDetail,
  metadata,
  positiveInteger,
  sourceState,
  summary,
} from "./database-benchmark-support.mts";

const output = resolve(argument("output"));
assertEvidenceOutputOutsideWorktree(output);
if (existsSync(output)) throw new Error(`refusing to overwrite prior evidence: ${output}`);
const source = sourceState();
assertClean(source);
const samples = positiveInteger("samples", 3);
const resetIterations = positiveInteger("reset-iterations", 5);
const catalogueIterations = positiveInteger("catalogue-iterations", 50);
const timings: Record<string, number[]> = {
  creation: [], emptyReset: [], userFixture: [], userReset: [],
  graphFixture: [], graphReset: [], close: [], catalogueQuery: [], cachedTruncate: [],
};
const report: Record<string, unknown> = {
  ...metadata(), source, samples, resetIterations, catalogueIterations, success: false,
  toolRelativePath: "scripts/test-database-lifecycle-benchmark.mts",
  harnessRelativePath: "packages/db/src/testing.ts", schemaRelativePath: "packages/db/src/schema.ts",
  migrationsRelativePath: "packages/db/migrations", timings,
  graph: ["users", "accounts", "profiles", "venues", "squads", "squad_members", "matches", "match_players", "events"],
};
async function timed(name: string, operation: () => Promise<unknown>) {
  const start = performance.now();
  await operation();
  timings[name]!.push(performance.now() - start);
}
async function seedGraph(db: TestDatabase["db"]) {
  const id = randomUUID();
  await db.insert(schema.users).values({ id, name: "Benchmark host", email: `${id}@example.com` });
  await db.insert(schema.accounts).values({ id: randomUUID(), userId: id, accountId: id, providerId: "fixture" });
  await db.insert(schema.profiles).values({ userId: id, displayName: "Benchmark host" });
  const [venue] = await db.insert(schema.venues).values({ name: "Benchmark", area: "Test", lat: 1, lng: 2 }).returning();
  const [squad] = await db.insert(schema.squads).values({ name: "Benchmark", normalizedHandle: id, createdBy: id }).returning();
  await db.insert(schema.squadMembers).values({ squadId: squad!.id, userId: id });
  const [match] = await db.insert(schema.matches).values({
    slug: id, squadId: squad!.id, hostId: id, venueId: venue!.id,
    kickoffAt: new Date("2026-09-10T20:00:00Z"), minPlayers: 10,
  }).returning();
  await db.insert(schema.matchPlayers).values({ matchId: match!.id, userId: id, rsvp: "in" });
  await db.insert(schema.events).values({ kind: "benchmark.graph", matchId: match!.id, userId: id });
}
async function assertGraph(db: TestDatabase["db"], expected: number) {
  for (const table of [schema.users, schema.accounts, schema.profiles, schema.venues, schema.squads, schema.squadMembers, schema.matches, schema.matchPlayers, schema.events]) {
    const [row] = await db.select({ count: count() }).from(table);
    assert.equal(row?.count, expected);
  }
}

try {
  for (let sample = 0; sample < samples; sample += 1) {
    let harness: TestDatabase | undefined;
    try {
      await timed("creation", async () => { harness = await createTestDatabase(); });
      assert.ok(harness);
      const active = harness;
      // Construction may legitimately contain migration seed data. Price the empty state only
      // after an untimed initial reset; include that distinction in the measurement contract.
      await active.reset();
      for (let iteration = 0; iteration < resetIterations; iteration += 1) {
        await timed("emptyReset", () => active.reset());
        await timed("userFixture", () => active.db.insert(schema.users).values({
          id: randomUUID(), name: "Benchmark", email: `${randomUUID()}@example.com`,
        }));
        assert.equal((await active.db.select().from(schema.users)).length, 1);
        await timed("userReset", () => active.reset());
        assert.equal((await active.db.select().from(schema.users)).length, 0);
        await timed("graphFixture", () => seedGraph(active.db));
        await assertGraph(active.db, 1);
        await timed("graphReset", () => active.reset());
        await assertGraph(active.db, 0);
      }
    } finally {
      if (harness) await timed("close", () => harness!.close());
    }
  }

  // Price reset's statements separately on a separate migrated client. Never an alternate
  // release harness; its table catalogue is intentionally not reused by createTestDatabase.
  const probeClient = new PGlite();
  try {
    const db = drizzle(probeClient, { schema, casing: "snake_case" });
    await migrate(db, { migrationsFolder: fileURLToPath(new URL("../packages/db/migrations", import.meta.url)) });
    for (let iteration = 0; iteration < catalogueIterations; iteration += 1) {
      let names: string[] = [];
      await timed("catalogueQuery", async () => {
        const tables = await probeClient.query<{ tablename: string }>("select tablename from pg_tables where schemaname = 'public'");
        assert.ok(tables.rows.length);
        names = tables.rows.map((row) => `"public"."${row.tablename.replaceAll('"', '""')}"`);
        if (iteration === 0) report.catalogueTableNames = tables.rows.map((row) => row.tablename).sort();
      });
      await timed("cachedTruncate", () => probeClient.exec(`truncate ${names.join(", ")} restart identity cascade`));
    }
  } finally { await probeClient.close(); }
  const after = sourceState();
  report.sourceAfter = after;
  assert.equal(after.commit, source.commit, "source commit changed during measurement");
  assertClean(after);
  report.summary = Object.fromEntries(Object.entries(timings).map(([name, values]) => [name, summary(values)]));
  report.success = true;
} catch (error) {
  report.error = errorDetail(error);
} finally {
  await writeFile(output, `${JSON.stringify(report, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
  if (!report.success) process.exitCode = 1;
  console.log(`lifecycle benchmark ${report.success ? "valid" : "FAILED"}: ${output}`);
}
