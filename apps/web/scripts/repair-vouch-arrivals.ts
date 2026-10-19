import { pathToFileURL } from "node:url";
import { getDb } from "@campus-ball/db";
import { repairVouchArrivals } from "../src/server/match/vouch-arrival-repair";

export function parseVouchRepairArgs(args: readonly string[]) {
  let matchId = "";
  let playerIds: string[] | undefined;
  let apply = false;
  let expectedFingerprint: string | undefined;
  const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--match-id" && !matchId) matchId = args[++index] ?? "";
    else if (arg === "--players" && !playerIds) playerIds = (args[++index] ?? "").split(",");
    else if (arg === "--apply" && !apply) apply = true;
    else if (arg === "--expect" && !expectedFingerprint) expectedFingerprint = args[++index];
    else throw new Error("Usage: --match-id UUID [--players ID,ID] [--apply --expect FINGERPRINT]");
  }
  if (!uuid.test(matchId) || (playerIds && (new Set(playerIds).size !== playerIds.length || playerIds.some(id => !uuid.test(id))))) throw new Error("A match UUID and distinct valid player UUIDs are required");
  if (apply !== Boolean(expectedFingerprint) || (expectedFingerprint && !/^[0-9a-f]{64}$/.test(expectedFingerprint))) throw new Error("Apply requires the reviewed dry-run fingerprint");
  return { matchId, playerIds, apply, expectedFingerprint };
}

async function main() {
  if (process.argv.slice(2).join(" ") === "--help") {
    console.log("Dry run: --match-id UUID\nOwner-approved apply only: add --apply --expect <dry-run-fingerprint>. Only the October 18, 5 PM match is allowed. Optional: --players ID,ID to narrow the reviewed rows. Uses DATABASE_URL; never prints names or credentials.");
    return;
  }
  const options = parseVouchRepairArgs(process.argv.slice(2));
  const db = getDb();
  try {
    const report = await repairVouchArrivals(db, options);
    console.log(JSON.stringify({ mode: report.mode, matchId: options.matchId, count: report.rows.length, changed: report.changed, fingerprint: report.fingerprint }));
    for (const row of report.rows) console.log(JSON.stringify({ match: row.slug, playerId: row.playerId, arrivedAt: row.arrivedAt, minutesLate: row.minutesLate, attendance: row.attendance }));
  } finally {
    await db.$client.end({ timeout: 5 });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => { console.error("Repair failed; no partial repair committed. Check arguments and review a fresh dry run locally."); process.exitCode = 1; });
}
