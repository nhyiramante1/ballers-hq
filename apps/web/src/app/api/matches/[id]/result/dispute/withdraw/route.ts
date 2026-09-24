import { matchDetailSchema, reviseMatchResultInput } from "@campus-ball/shared";
import { getDb } from "@campus-ball/db";
import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { createMatchService } from "@/server/match/service";
import { withdrawMatchResultDispute } from "@/server/match/result";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return apiResponse(async () => {
    const actorId = await requireUserId(request);
    const { id } = await context.params;
    const matchId = parseId(id);
    const input = await parseJson(request, reviseMatchResultInput);
    await withdrawMatchResultDispute(getDb(), { matchId, actorId, input });
    return matchDetailSchema.parse(await createMatchService().get(
      matchId, actorId, input.actingSquadId, request.headers.has("X-Client-Build"),
    ));
  });
}
