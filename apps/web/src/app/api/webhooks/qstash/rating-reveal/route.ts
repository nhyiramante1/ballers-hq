import { getDb } from "@campus-ball/db";
import { apiResponse } from "@/server/http";
import { runRatingRevealJob } from "@/server/rating/reveal-job";
import { parseRatingRevealBody } from "@/server/qstash/service";
import { verifiedQStashBody } from "@/server/qstash/webhook";

export async function POST(request: Request) {
  return apiResponse(async () => {
    const body = await verifiedQStashBody(request);
    const { matchId } = parseRatingRevealBody(body);
    const db = getDb();
    return runRatingRevealJob(db, matchId);
  });
}
