import { getDb } from "@campus-ball/db";
import { competitionDetailSchema, competitionSchema, createCompetitionInput } from "@campus-ball/shared";
import { apiResponse, parseJson, requireUserId } from "@/server/http";
import { createCompetitionService } from "@/server/competition/service";

export async function GET(request: Request) {
  return apiResponse(async () => competitionSchema.array().parse(
    await createCompetitionService(getDb()).list(await requireUserId(request)),
  ));
}

export async function POST(request: Request) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const input = await parseJson(request, createCompetitionInput);
    return competitionDetailSchema.parse(await createCompetitionService(getDb()).create(input, userId));
  });
}
