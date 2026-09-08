/**
 * Are all generated migrations actually applied to the database this app talks to?
 *
 * **Written after a production outage on 2026-08-26.** Migration `0017` added two columns, the code
 * that selects them deployed automatically on push, and the migration was never run — so every
 * squad query against production failed with "column does not exist" and Home and Squad returned
 * 500 on a binary that was under App Review at the time. The binary had not changed; the ground
 * moved under it.
 *
 * **The asymmetry is the whole hazard and it is structural, not a slip.** Vercel deploys on push.
 * `drizzle-kit migrate` runs when a person remembers. Every schema change therefore has a window
 * where the code is live and the column is not, and nothing in the repository noticed — the
 * typecheck passes (the TypeScript schema is consistent with itself), the suite passes (PGlite
 * builds its database *from* that schema, so it always has the new column), and the only place the
 * disagreement exists is between the deployed server and the real database.
 *
 * That is why this reads the migration journal rather than the schema: it compares what has been
 * *generated* against what has been *applied*, which is the one comparison neither the compiler nor
 * the tests can make.
 *
 * Run it before pushing a schema change, and after deploying one:
 *   node scripts/check-migrations-applied.mjs
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const dir = (path) => fileURLToPath(new URL(path, import.meta.url));
// Resolved from the db package, which is where `postgres` is a dependency — the repo root has no
// direct dependency on a driver and should not gain one for a script.
const postgres = createRequire(dir("../packages/db/package.json"))("postgres");

function databaseUrl() {
  const raw = readFileSync(dir("../apps/web/.env.local"), "utf8");
  const line = raw.split(/\r?\n/).find((entry) => entry.startsWith("DATABASE_URL"));
  if (!line) throw new Error("DATABASE_URL is not in apps/web/.env.local");
  return line.slice(line.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "");
}

const journal = JSON.parse(readFileSync(dir("../packages/db/migrations/meta/_journal.json"), "utf8"));
const generated = journal.entries.map((entry) => entry.tag);

const sql = postgres(databaseUrl(), { ssl: "require", max: 1 });
try {
  const applied = await sql`select count(*)::int as n from drizzle.__drizzle_migrations`;
  const appliedCount = applied[0]?.n ?? 0;

  console.log(`generated: ${generated.length}`);
  console.log(`applied:   ${appliedCount}`);

  if (appliedCount < generated.length) {
    const missing = generated.slice(appliedCount);
    console.error("");
    console.error(`UNAPPLIED MIGRATIONS: ${missing.join(", ")}`);
    console.error("");
    console.error("The deployed server will select columns this database does not have.");
    console.error("Run: pnpm --filter @campus-ball/db migrate");
    process.exitCode = 1;
  } else {
    console.log("\nAll generated migrations are applied.");
  }
} finally {
  await sql.end();
}
