import { getDb } from "@campus-ball/db";
import { generateLineupInput, matchDetailSchema } from "@campus-ball/shared";

import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { generateLineup } from "@/server/lineup/service";
import { createMatchService } from "@/server/match/service";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiResponse(async () => {
    const hostId = await requireUserId(request);
    const matchId = parseId((await params).id);
    const input = await parseJson(request, generateLineupInput);
    const db = getDb();
    await generateLineup(db, { matchId, hostId, input });
    return matchDetailSchema.parse(await createMatchService(db).get(matchId, hostId));
  });
}
