import { getDb } from "@campus-ball/db";
import { matchDetailSchema, vouchAttendanceInput, correctVouchedArrivalInput } from "@campus-ball/shared";
import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { undoAttendanceVouch, vouchAttendance, correctVouchedArrival } from "@/server/match/attendance";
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
    const input = request.body === null ? {} : await parseJson(request, vouchAttendanceInput);
    await vouchAttendance(db, { matchId, playerId, reporterId, ...('arrivedAt' in input && input.arrivedAt ? { arrivedAt: new Date(input.arrivedAt) } : {}) });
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

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string; playerId: string }> }) {
  return apiResponse(async () => {
    const reporterId = await requireUserId(request), path = await params;
    const matchId = parseId(path.id), playerId = parseId(path.playerId);
    const input = await parseJson(request, correctVouchedArrivalInput), db = getDb();
    await correctVouchedArrival(db, { matchId, playerId, reporterId, arrivedAt: new Date(input.arrivedAt) });
    return matchDetailSchema.parse(await createMatchService(db).get(matchId, reporterId));
  });
}
