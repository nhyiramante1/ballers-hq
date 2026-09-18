import { getDb } from "@campus-ball/db";
import { matchDetailSchema, saveSideLineupInput } from "@campus-ball/shared";
import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { saveSideLineup } from "@/server/lineup/service";
import { createMatchService } from "@/server/match/service";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return apiResponse(async () => {
    const actorId = await requireUserId(request);
    const matchId = parseId((await params).id);
    const input = await parseJson(request, saveSideLineupInput);
    const db = getDb();
    await saveSideLineup(db, { matchId, actorId, input });
    return matchDetailSchema.parse(await createMatchService(db).get(matchId, actorId, input.sideSquadId));
  });
}
