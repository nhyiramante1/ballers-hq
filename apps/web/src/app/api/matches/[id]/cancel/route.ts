import { getDb } from "@campus-ball/db";
import { matchDetailSchema } from "@campus-ball/shared";
import { apiResponse, parseId, requireUserId } from "@/server/http";
import { createMatchService } from "@/server/match/service";
import { qstashClientFromEnv } from "@/server/qstash/client";
import { cancelMatch } from "@/server/qstash/service";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiResponse(async () => {
    const hostId = await requireUserId(request);
    const { id: rawId } = await params;
    const matchId = parseId(rawId);
    const db = getDb();
    await cancelMatch(db, qstashClientFromEnv(), { matchId, hostId });
    return matchDetailSchema.parse(await createMatchService(db).get(matchId, hostId));
  });
}
