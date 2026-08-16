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
 */
import { config as loadEnv } from "dotenv";

loadEnv({ path: ".env.local", quiet: true });

const { createQStashClient, qstashDemoReseedUrl } = await import("../src/server/qstash/client");
const { DEMO_RESEED_CRON, ensureDemoReseedSchedule } = await import("../src/server/qstash/service");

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

console.log(`destination: ${destination}`);
console.log(`cron:        ${DEMO_RESEED_CRON}`);
switch (result.state) {
  case "created":
    console.log(`created schedule ${result.scheduleId}`);
    break;
  case "exists":
    console.log(`already registered as ${result.scheduleId}; nothing to do`);
    break;
  case "cron_differs":
    console.log(
      `schedule ${result.scheduleId} already exists with cron "${result.existingCron}", ` +
        `which differs from "${DEMO_RESEED_CRON}". Left unchanged — delete it in the QStash ` +
        "console and re-run if the new cron is the one you want.",
    );
    break;
}
