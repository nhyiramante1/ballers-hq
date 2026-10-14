import { getDb } from "@campus-ball/db";
import { matchDetailSchema } from "@campus-ball/shared";
import { apiResponse, parseId, requireUserId } from "@/server/http";
import { undoAttendanceVouch, vouchAttendance } from "@/server/match/attendance";
import { createMatchService } from "@/server/match/service";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; playerId: string }> },
) {
  return apiResponse(async () => {
    const reporterId = await requireUserId(request);
    const { id: rawId, playerId: rawPlayerId } = await params;
    const matchId = parseId(rawId);
    const playerId = parseId(rawPlayerId);
    const db = getDb();
    await vouchAttendance(db, { matchId, playerId, reporterId });
    return matchDetailSchema.parse(await createMatchService(db).get(matchId, reporterId));
  });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; playerId: string }> },
) {
  return apiResponse(async () => {
    const reporterId = await requireUserId(request);
    const { id: rawId, playerId: rawPlayerId } = await params;
    const matchId = parseId(rawId);
    const playerId = parseId(rawPlayerId);
    const db = getDb();
    await undoAttendanceVouch(db, { matchId, playerId, reporterId });
    return matchDetailSchema.parse(await createMatchService(db).get(matchId, reporterId));
  });
}
