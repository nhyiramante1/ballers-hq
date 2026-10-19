import { getDb } from "@campus-ball/db";
import { matchDetailSchema } from "@campus-ball/shared";
import { z } from "zod";
import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { setMatchNotPlayed } from "@/server/match/not-played";
import { createMatchService } from "@/server/match/service";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return apiResponse(async () => {
    const actorId = await requireUserId(request);
    const matchId = parseId((await params).id);
    const input = await parseJson(request, z.object({ undo: z.boolean().optional() }));
    const db = getDb();
    await setMatchNotPlayed(db, { matchId, actorId, ...input });
    return matchDetailSchema.parse(await createMatchService(db).get(matchId, actorId));
  });
}
