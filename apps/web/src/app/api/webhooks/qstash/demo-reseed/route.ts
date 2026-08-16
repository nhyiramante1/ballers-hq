import { getDb } from "@campus-ball/db";
import { apiResponse } from "@/server/http";
import { rollDemoMatchForward } from "@/server/demo-match/service";
import { verifiedQStashBody } from "@/server/qstash/webhook";

/**
 * Rolls the public demo match to the coming Saturday, on a QStash cron.
 *
 * Signature-verified exactly like the reminder webhook and through the same helper, because
 * this writes to a row the marketing page reads and is otherwise an open endpoint. There is
 * no body to parse — the schedule carries one only because QStash wants something to POST —
 * so the body is read for verification and then deliberately unused.
 */
export async function POST(request: Request) {
  return apiResponse(async () => {
    await verifiedQStashBody(request);
    return rollDemoMatchForward(getDb());
  });
}
