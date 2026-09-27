import { getDb } from "@campus-ball/db";
import { competitionDetailSchema, scheduleCompetitionRoundInput } from "@campus-ball/shared";
import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { createCompetitionService } from "@/server/competition/service";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return apiResponse(async () => {
    const actorId = await requireUserId(request);
    const input = await parseJson(request, scheduleCompetitionRoundInput);
    return competitionDetailSchema.parse(await createCompetitionService(getDb()).schedule(
      parseId((await params).id), input, actorId,
    ));
  });
}
