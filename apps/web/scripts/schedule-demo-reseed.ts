/**
 * Registers the weekly demo-match reseed with QStash. **Owner-run, once.**
 *
 *   pnpm --filter @campus-ball/web exec tsx scripts/schedule-demo-reseed.ts
 *
 * Talks to the real QStash account, so it is not a test and is not collected by any vitest
 * project. Safe to run more than once: it looks for an existing schedule on the same
 * destination first and creates nothing if one is there. If a schedule exists with a
 * different cron it says so and changes nothing, rather than quietly rewriting a job
 * somebody may have adjusted in the console on purpose.
 *
 * Requires `QSTASH_TOKEN` and either `QSTASH_CALLBACK_BASE_URL` or `BETTER_AUTH_URL` to
 * point at the deployed site — a schedule registered against `localhost` is a job QStash
 * can never deliver.
 *
 * **Neither is true of a local checkout today, checked rather than assumed on 2026-08-16.**
 * The four QStash variables live in Vercel and are in no local `.env.local`, and
 * `BETTER_AUTH_URL` is `http://localhost:3000` there, which the guard below refuses. So
 * this script runs only where the production environment is present. The one-time
 * alternative is creating the schedule in the QStash console by hand — same destination,
 * same cron, no credentials leaving Vercel — and `ensureDemoReseedSchedule` remains the
 * tested description of what that schedule should be.
 *
 * **Static imports and no top-level await**, matching `seed-demo-match.ts`. `apps/web` is
 * not `"type": "module"`, so `tsx` transforms this to CJS, where top-level await fails at
 * build time rather than runtime.
 */
import { pathToFileURL } from "node:url";
import { config as loadEnv } from "dotenv";
import { createQStashClient, qstashDemoReseedUrl } from "../src/server/qstash/client";
import { DEMO_RESEED_CRON, ensureDemoReseedSchedule } from "../src/server/qstash/service";

loadEnv({ path: ".env.local", quiet: true });

async function registerDemoReseed(): Promise<string> {
  const token = process.env["QSTASH_TOKEN"];
  if (!token) throw new Error("QSTASH_TOKEN is required to register the demo reseed schedule");

  const destination = qstashDemoReseedUrl();
  if (destination.includes("localhost") || destination.includes("127.0.0.1")) {
    throw new Error(
      `Refusing to register a schedule QStash cannot reach: ${destination}. ` +
        "Set QSTASH_CALLBACK_BASE_URL to the deployed site.",
    );
  }

  const client = createQStashClient({ token, baseUrl: process.env["QSTASH_URL"] });
  const result = await ensureDemoReseedSchedule(client, destination, DEMO_RESEED_CRON);
  const header = `destination: ${destination}\ncron:        ${DEMO_RESEED_CRON}\n`;

  switch (result.state) {
    case "created":
      return `${header}created schedule ${result.scheduleId}\n`;
    case "exists":
      return `${header}already registered as ${result.scheduleId}; nothing to do\n`;
    case "cron_differs":
      return `${header}schedule ${result.scheduleId} already exists with cron ` +
        `"${result.existingCron}", which differs from "${DEMO_RESEED_CRON}". Left unchanged ` +
        "— delete it in the QStash console and re-run if the new cron is the one you want.\n";
  }
}

const entryPath = process.argv[1];
if (entryPath && import.meta.url === pathToFileURL(entryPath).href) {
  registerDemoReseed()
    .then((message) => {
      process.stdout.write(message, () => process.exit(0));
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      process.stderr.write(`${message}\n`, () => process.exit(1));
    });
}
