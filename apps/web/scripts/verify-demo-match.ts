import { pathToFileURL } from "node:url";
import { getDb } from "@campus-ball/db";
import { DEMO_MATCH_SLUG } from "../src/server/demo-match/config";
import { getPublicMatch } from "../src/server/match/guest";

export async function verifyDemoMatch(): Promise<void> {
  const match = await getPublicMatch(getDb(), DEMO_MATCH_SLUG);
  if (match.counts.confirmed !== 10 || match.counts.guestsPending !== 2) {
    throw new Error(
      `Demo match counts drifted: ${match.counts.confirmed} confirmed, ${match.counts.guestsPending} pending`,
    );
  }
  const ball = match.roles.find((role) => role.kind === "ball");
  if (!ball?.isRequired || !ball.claimedByName) {
    throw new Error("Demo match must have its required ball role claimed");
  }
}

const entryPath = process.argv[1];
if (entryPath && import.meta.url === pathToFileURL(entryPath).href) {
  verifyDemoMatch().then(() => {
    process.stdout.write("Verified match-on: 10 confirmed, 2 pending, ball claimed.\n", () => process.exit(0));
  }).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${message}\n`, () => process.exit(1));
  });
}
