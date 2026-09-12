import { squadSearchResultSchema } from "@campus-ball/shared";
import { apiResponse, parseId, requireUserId } from "@/server/http";
import { createMatchService } from "@/server/match/service";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const { id } = await context.params;
    const query = new URL(request.url).searchParams.get("q") ?? "";
    return squadSearchResultSchema.array().parse(
      await createMatchService().searchSquadOpponents(parseId(id), query, userId),
    );
  });
}
