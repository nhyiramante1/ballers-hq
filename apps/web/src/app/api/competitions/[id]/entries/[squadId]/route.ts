import { getDb } from "@campus-ball/db";
import { competitionDetailSchema, respondCompetitionEntryInput } from "@campus-ball/shared";
import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { createCompetitionService } from "@/server/competition/service";

type Context = { params: Promise<{ id: string; squadId: string }> };

export async function POST(request: Request, { params }: Context) {
  return apiResponse(async () => {
    const actorId = await requireUserId(request);
    const values = await params;
    const input = await parseJson(request, respondCompetitionEntryInput);
    return competitionDetailSchema.parse(await createCompetitionService(getDb()).respond(
      parseId(values.id), parseId(values.squadId), input, actorId,
    ));
  });
}
