/**
 * Moves the public demo match to the coming Saturday. **Owner-run**, against live Neon.
 *
 *   pnpm --filter @campus-ball/web exec tsx scripts/roll-demo-match.ts
 *
 * This is the manual form of what the QStash cron does unattended, and it exists because
 * the two need different credentials: rolling the match needs only `DATABASE_URL`, while
 * *registering* the schedule needs `QSTASH_TOKEN`, which lives in Vercel rather than on
 * anybody's machine. So the landing page can be repaired now without waiting for the
 * schedule to be set up.
 *
 * **Deliberately not `seed-demo-match.ts`.** That script deletes the demo's events, roles,
 * players, ratings and attendance reports and rewrites them, which is what you want when
 * establishing the row and far more than you want when the only thing wrong is a stale
 * kickoff. This updates four columns and cannot touch anything else.
 *
 * Idempotent: run it any day of the week and it names the same upcoming Saturday.
 */
import { pathToFileURL } from "node:url";
import { config as loadEnv } from "dotenv";

loadEnv({ path: ".env.local", quiet: true });

const entryPath = process.argv[1];
if (entryPath && import.meta.url === pathToFileURL(entryPath).href) {
  const { getDb } = await import("@campus-ball/db");
  const { rollDemoMatchForward } = await import("../src/server/demo-match/service");

  rollDemoMatchForward(getDb())
    .then((result) => {
      const message = result.rolled
        ? `Demo match kickoff is now ${result.kickoffAt}.\n`
        : "No demo match in this database; nothing to roll. Run seed-demo-match.ts first.\n";
      process.stdout.write(message, () => process.exit(0));
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      process.stderr.write(`${message}\n`, () => process.exit(1));
    });
}
