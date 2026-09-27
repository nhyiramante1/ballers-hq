import { getDb } from "@campus-ball/db";
import { competitionDetailSchema, competitionTiebreakInput } from "@campus-ball/shared";
import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { createCompetitionService } from "@/server/competition/service";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return apiResponse(async () => {
    const actorId = await requireUserId(request);
    const input = await parseJson(request, competitionTiebreakInput);
    return competitionDetailSchema.parse(await createCompetitionService(getDb()).setTiebreak(
      parseId((await params).id), input, actorId,
    ));
  });
}
