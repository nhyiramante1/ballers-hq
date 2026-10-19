import { matchDetailSchema, onMyWayInput } from "@campus-ball/shared";
import { getDb } from "@campus-ball/db";
import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { sayOnMyWay } from "@/server/match/on-my-way";
import { createMatchService } from "@/server/match/service";

/**
 * #273. Mirrors the check-in route exactly: authenticate, parse, write, then hand back the whole
 * match detail rather than a bare acknowledgement — so the screen that just showed "On my way ·
 * 10 min" is rendering the server's own projection and cannot drift from it.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const input = await parseJson(request, onMyWayInput);
    const { id: rawId } = await params;
    const id = parseId(rawId);
    await sayOnMyWay(getDb(), { matchId: id, userId, input });
    return matchDetailSchema.parse(await createMatchService().get(id, userId));
  });
}
