import { getDb } from "@campus-ball/db";
import { matchDetailSchema } from "@campus-ball/shared";
import { apiResponse, parseId, requireUserId } from "@/server/http";
import { rejectGuest } from "@/server/match/guest";
import { createMatchService } from "@/server/match/service";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; playerId: string }> },
) {
  return apiResponse(async () => {
    const hostId = await requireUserId(request);
    const { id: rawId, playerId: rawPlayerId } = await params;
    const matchId = parseId(rawId);
    const playerId = parseId(rawPlayerId);
    const db = getDb();
    await rejectGuest(db, { matchId, playerId, hostId });
    return matchDetailSchema.parse(await createMatchService(db).get(matchId, hostId));
  });
}
