import { createSquadMatchInput, matchDetailSchema } from "@campus-ball/shared";
import { apiResponse, parseJson, requireUserId } from "@/server/http";
import { createMatchService } from "@/server/match/service";

export async function POST(request: Request) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const input = await parseJson(request, createSquadMatchInput);
    return matchDetailSchema.parse(await createMatchService().createSquadMatch(input, userId));
  });
}
