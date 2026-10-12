import { offAppOpponentMatchSchema, squadOpponentSuggestionSchema } from "@campus-ball/shared";
import { z } from "zod";
import { apiResponse, parseId, requireUserId } from "@/server/http";
import { createMatchService } from "@/server/match/service";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const { id } = await context.params;
    const opponentName = z.string().trim().min(1).max(60).optional()
      .parse(new URL(request.url).searchParams.get("name") ?? undefined);
    const service = createMatchService();
    return opponentName === undefined
      ? squadOpponentSuggestionSchema.array().parse(await service.suggestSquadOpponents(parseId(id), userId))
      : offAppOpponentMatchSchema.array().parse(
        await service.matchOffAppOpponentSuggestions(parseId(id), opponentName, userId),
      );
  });
}
