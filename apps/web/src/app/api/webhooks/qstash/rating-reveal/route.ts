import { getDb } from "@campus-ball/db";
import { apiResponse } from "@/server/http";
import { revealRatings } from "@/server/rating/service";
import { parseRatingRevealBody } from "@/server/qstash/service";
import { verifiedQStashBody } from "@/server/qstash/webhook";
import { notifyRatingsRevealed } from "@/server/push/rating-events";
import { bestEffortApnsSender } from "@/server/push/runtime";

export async function POST(request: Request) {
  return apiResponse(async () => {
    const body = await verifiedQStashBody(request);
    const { matchId } = parseRatingRevealBody(body);
    const db = getDb();
    const outcome = await revealRatings(db, { matchId });
    if (outcome.status === "revealed") {
      await notifyRatingsRevealed(db, bestEffortApnsSender(), matchId);
    }
    return outcome;
  });
}
