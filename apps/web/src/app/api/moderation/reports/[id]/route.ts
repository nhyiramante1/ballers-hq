import { getDb } from "@campus-ball/db";
import { moderationReportV19Schema, updateModerationReportInput } from "@campus-ball/shared";

import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { updateModerationReport } from "@/server/moderation/service";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  return apiResponse(async () => moderationReportV19Schema.parse(await updateModerationReport(getDb(), {
    operatorId: await requireUserId(request),
    reportId: parseId((await params).id),
    input: await parseJson(request, updateModerationReportInput),
  })));
}
