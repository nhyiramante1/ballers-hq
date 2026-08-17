import { pathToFileURL } from "node:url";
import { config as loadEnv } from "dotenv";
import { getDb } from "@campus-ball/db";
import {
  auditLegacySquadMemberships,
  backfillLegacySquadMemberships,
} from "../src/server/squad/bootstrap";

loadEnv({ path: ".env.local", quiet: true });

/**
 * Audits by default. `--apply` is intentionally required because that mode writes to the
 * configured database and repository policy requires fresh owner approval for every run.
 */
async function main(): Promise<void> {
  const db = getDb();
  const before = await auditLegacySquadMemberships(db);
  process.stdout.write(
    `Users: ${before.totalUsers}; legacy members: ${before.legacyMembers}; missing: ${before.missingUserIds.length}.\n`,
  );

  if (!process.argv.includes("--apply")) {
    process.stdout.write("Audit only. Re-run with --apply after fresh production-write approval.\n");
    return;
  }

  const inserted = await backfillLegacySquadMemberships(db);
  const after = await auditLegacySquadMemberships(db);
  process.stdout.write(
    `Inserted ${inserted}; remaining missing: ${after.missingUserIds.length}.\n`,
  );
}

const entryPath = process.argv[1];
if (entryPath && import.meta.url === pathToFileURL(entryPath).href) {
  main().then(() => process.exit(0)).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${message}\n`, () => process.exit(1));
  });
}
