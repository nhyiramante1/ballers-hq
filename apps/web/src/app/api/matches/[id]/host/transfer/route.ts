import { getDb } from "@campus-ball/db";
import { matchDetailSchema, transferHostInput } from "@campus-ball/shared";
import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { dropHostAndTransfer } from "@/server/match/rsvp";
import { createMatchService } from "@/server/match/service";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiResponse(async () => {
    const hostId = await requireUserId(request);
    const input = await parseJson(request, transferHostInput);
    const { id: rawId } = await params;
    const matchId = parseId(rawId);
    const db = getDb();
    await dropHostAndTransfer(db, { matchId, hostId, nomineeId: input.nomineeId });
    return matchDetailSchema.parse(await createMatchService(db).get(matchId, hostId));
  });
}
