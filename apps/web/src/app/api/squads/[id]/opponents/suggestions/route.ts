import { offAppOpponentMatchSchema, squadOpponentSuggestionSchema } from "@campus-ball/shared";
import { z } from "zod";
import { ApiError } from "@/server/errors";
import { apiResponse, parseId, requireUserId } from "@/server/http";
import { createMatchService } from "@/server/match/service";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const { id } = await context.params;
    const parsedName = z.string().trim().min(1).max(60).optional()
      .safeParse(new URL(request.url).searchParams.get("name") ?? undefined);
    if (!parsedName.success) {
      throw new ApiError("validation_failed", "Opponent name is invalid");
    }
    const opponentName = parsedName.data;
    const service = createMatchService();
    return opponentName === undefined
      ? squadOpponentSuggestionSchema.array().parse(await service.suggestSquadOpponents(parseId(id), userId))
      : offAppOpponentMatchSchema.array().parse(
        await service.matchOffAppOpponentSuggestions(parseId(id), opponentName, userId),
      );
  });
}
