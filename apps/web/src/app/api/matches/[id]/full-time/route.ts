import { getDb } from "@campus-ball/db";
import { matchDetailSchema } from "@campus-ball/shared";

import { apiResponse, parseId, requireUserId } from "@/server/http";
import { endMatch } from "@/server/match/full-time";
import { createMatchService } from "@/server/match/service";
import { qstashClientFromEnv } from "@/server/qstash/client";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiResponse(async () => {
    const actorId = await requireUserId(request);
    const { id: rawId } = await params;
    const matchId = parseId(rawId);
    const db = getDb();
    await endMatch(db, qstashClientFromEnv(), { matchId, actorId });
    return matchDetailSchema.parse(await createMatchService(db).get(matchId, actorId));
  });
}
