import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import {
  APPLE_SERVICES_ID,
  APPLE_TEAM_ID,
  generateAppleClientSecret,
} from "../src/lib/apple-client-secret";

/**
 * CLI wrapper only. The signing itself lives in `src/lib/apple-client-secret.ts` so it can
 * be tested — this directory is excluded from the default suite because its other tests
 * write to the owner's live database.
 *
 * Unlike its neighbours, this script touches no database and is safe to run without asking.
 */
async function main(argv: string[]): Promise<void> {
  const { values } = parseArgs({
    args: argv,
    options: {
      "key-file": { type: "string" },
      "key-id": { type: "string" },
      "team-id": { type: "string", default: APPLE_TEAM_ID },
      "client-id": { type: "string", default: APPLE_SERVICES_ID },
    },
    strict: true,
  });
  const keyFile = values["key-file"];
  const keyId = values["key-id"];
  if (!keyFile || !keyId) {
    throw new Error(
      "Usage: pnpm exec tsx apps/web/scripts/generate-apple-client-secret.ts " +
        "--key-file <AuthKey.p8> --key-id <Apple Key ID> " +
        "[--team-id <Team ID>] [--client-id <Services ID>]",
    );
  }
  const privateKey = await readFile(keyFile, "utf8");
  const generated = generateAppleClientSecret({
    privateKey,
    keyId,
    teamId: values["team-id"],
    clientId: values["client-id"],
  });

  process.stdout.write([
    "APPLE_CLIENT_SECRET (copy the value inside the quotes):",
    `APPLE_CLIENT_SECRET="${generated.token}"`,
    "",
    `EXPIRES - RENEW BEFORE: ${generated.expiresAt.toISOString()}`,
    "Apple sign-in will stop when this JWT expires; schedule renewal now.",
    "",
  ].join("\n"));
}

const entryPath = process.argv[1];
if (entryPath && import.meta.url === pathToFileURL(entryPath).href) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${message}\n`, () => { process.exitCode = 1; });
  });
}
