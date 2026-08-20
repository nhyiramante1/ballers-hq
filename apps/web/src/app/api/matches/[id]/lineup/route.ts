import { getDb } from "@campus-ball/db";
import { matchDetailSchema, saveLineupInput } from "@campus-ball/shared";

import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { saveLineup } from "@/server/lineup/service";
import { createMatchService } from "@/server/match/service";

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiResponse(async () => {
    const hostId = await requireUserId(request);
    const matchId = parseId((await params).id);
    const input = await parseJson(request, saveLineupInput);
    const db = getDb();
    await saveLineup(db, { matchId, hostId, input });
    return matchDetailSchema.parse(await createMatchService(db).get(matchId, hostId));
  });
}
