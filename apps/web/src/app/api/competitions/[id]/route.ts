import { getDb } from "@campus-ball/db";
import { competitionDetailSchema } from "@campus-ball/shared";
import { apiResponse, parseId, requireUserId } from "@/server/http";
import { createCompetitionService } from "@/server/competition/service";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return apiResponse(async () => competitionDetailSchema.parse(
    await createCompetitionService(getDb()).get(parseId((await params).id), await requireUserId(request)),
  ));
}
