import { matchDetailSchema } from "@campus-ball/shared";
import { apiResponse, parseId, requireUserId } from "@/server/http";
import { createMatchService } from "@/server/match/service";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const { id: rawId } = await params;
    const id = parseId(rawId);
    const side = new URL(request.url).searchParams.get("sideSquadId");
    const service = createMatchService();
    return matchDetailSchema.parse(await (side === null ? service.get(id, userId) : service.get(id, userId, parseId(side))));
  });
}
