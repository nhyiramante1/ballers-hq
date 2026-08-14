import { pathToFileURL } from "node:url";
import { getDb } from "@campus-ball/db";
import { backfillMissingProfiles } from "../src/server/profile/bootstrap";

const entryPath = process.argv[1];
if (entryPath && import.meta.url === pathToFileURL(entryPath).href) {
  backfillMissingProfiles(getDb()).then((count) => {
    process.stdout.write(`Backfilled ${count} profile${count === 1 ? "" : "s"}.\n`, () => process.exit(0));
  }).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${message}\n`, () => process.exit(1));
  });
}
