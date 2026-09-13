import { getDb } from "@campus-ball/db";
import { matchDetailSchema, generateSideLineupInput } from "@campus-ball/shared";
import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { generateSideLineup } from "@/server/lineup/service";
import { createMatchService } from "@/server/match/service";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return apiResponse(async () => {
    const actorId = await requireUserId(request);
    const matchId = parseId((await params).id);
    const input = await parseJson(request, generateSideLineupInput);
    const db = getDb();
    await generateSideLineup(db, { matchId, actorId, input });
    return matchDetailSchema.parse(await createMatchService(db).get(matchId, actorId, input.sideSquadId));
  });
}
