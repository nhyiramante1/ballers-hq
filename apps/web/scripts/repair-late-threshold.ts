import { pathToFileURL } from "node:url";
import { getDb } from "@campus-ball/db";
import { repairLateThreshold } from "../src/server/match/late-threshold-repair";

export function parseLateRepairArgs(args: readonly string[]): { apply: boolean; expectedFingerprint?: string } {
  let apply = false;
  let expectedFingerprint: string | undefined;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--apply" && !apply) apply = true;
    else if (arg === "--expect" && expectedFingerprint === undefined && /^[0-9a-f]{64}$/.test(args[i + 1] ?? "")) {
      expectedFingerprint = args[++i];
    } else throw new Error("Usage: repair-late-threshold.ts [--apply --expect <reviewed-dry-run-fingerprint>]");
  }
  if (apply !== (expectedFingerprint !== undefined)) throw new Error("Apply requires both --apply and --expect after owner approval");
  return { apply, expectedFingerprint };
}

async function main() {
  if (process.argv.slice(2).join(" ") === "--help") {
    console.log("Dry run: repair-late-threshold.ts\nOnly after owner reviews dry run and approves: --apply --expect <fingerprint>\nUses DATABASE_URL; never prints it.");
    return;
  }
  const options = parseLateRepairArgs(process.argv.slice(2)); // Validate before opening a connection.
  const db = getDb();
  try {
    const report = await repairLateThreshold(db, options);
    console.log(JSON.stringify({ mode: report.mode, count: report.rows.length, changed: report.changed, fingerprint: report.fingerprint }));
    for (const row of report.rows) console.log(JSON.stringify({ matchId: row.matchId, match: row.slug,
      playerId: row.playerId, kickoffAt: row.kickoffAt.toISOString(), checkedInAt: row.checkedInAt?.toISOString(),
      from: "late", to: "present" }));
  } finally { await db.$client.end({ timeout: 5 }); }
}

const entryPath = process.argv[1];
if (entryPath && import.meta.url === pathToFileURL(entryPath).href) {
  main().catch(() => { console.error("Repair failed; no partial repair committed. Review the dry run/connection locally."); process.exitCode = 1; });
}
