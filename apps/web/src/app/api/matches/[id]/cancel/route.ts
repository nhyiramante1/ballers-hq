import { getDb } from "@campus-ball/db";
import { cancelMatchInput, matchDetailSchema } from "@campus-ball/shared";
import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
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
    const input = await parseJson(request, cancelMatchInput);
    const db = getDb();
    await cancelMatch(db, qstashClientFromEnv(), { matchId, hostId, ...input });
    return matchDetailSchema.parse(await createMatchService(db).get(matchId, hostId));
  });
}
