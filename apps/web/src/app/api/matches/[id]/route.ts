import { matchDetailSchema, updateMatchDetailsInput } from "@campus-ball/shared";
import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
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
    const supportsTwoSidedResultDisputes = request.headers.has("X-Client-Build");
    const service = createMatchService();
    return matchDetailSchema.parse(await service.get(
      id, userId, side === null ? undefined : parseId(side), supportsTwoSidedResultDisputes,
    ));
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const { id: rawId } = await params;
    const input = await parseJson(request, updateMatchDetailsInput);
    return matchDetailSchema.parse(await createMatchService().updateDetails(parseId(rawId), input, userId));
  });
}
