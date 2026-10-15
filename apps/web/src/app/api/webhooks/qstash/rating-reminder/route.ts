import { getDb } from "@campus-ball/db";
import { apiResponse } from "@/server/http";
import { parseRatingRevealBody } from "@/server/qstash/service";
import { verifiedQStashBody } from "@/server/qstash/webhook";
import { notifyRatingPrompt } from "@/server/push/rating-prompts";
import { bestEffortApnsSender } from "@/server/push/runtime";

export async function POST(request: Request) {
  return apiResponse(async () => {
    const { matchId } = parseRatingRevealBody(await verifiedQStashBody(request));
    return notifyRatingPrompt(getDb(), bestEffortApnsSender(), matchId, "rate_reminder");
  });
}
