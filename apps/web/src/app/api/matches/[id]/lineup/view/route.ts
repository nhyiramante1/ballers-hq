import { getDb } from "@campus-ball/db";
import { matchDetailSchema, updateMatchLineupViewInput } from "@campus-ball/shared";
import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { updateMatchLineupView } from "@/server/lineup/preferences";
import { createMatchService } from "@/server/match/service";
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const matchId = parseId((await params).id);
    const input = await parseJson(request, updateMatchLineupViewInput);
    const db = getDb();
    await updateMatchLineupView(db, userId, matchId, input);
    return matchDetailSchema.parse(await createMatchService(db).get(matchId, userId, input.sideSquadId));
  });
}
