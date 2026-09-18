import { acceptSquadMatchInput, matchDetailSchema } from "@campus-ball/shared";
import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { createMatchService } from "@/server/match/service";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const { id } = await context.params;
    const input = await parseJson(request, acceptSquadMatchInput);
    return matchDetailSchema.parse(await createMatchService().acceptSquadMatch(parseId(id), userId, input));
  });
}
