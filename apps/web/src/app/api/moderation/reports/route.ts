import { getDb } from "@campus-ball/db";
import {
  createModerationReportInput,
  moderationReportV19Schema,
} from "@campus-ball/shared";

import { apiResponse, parseJson, requireUserId } from "@/server/http";
import { createModerationReport, listModerationReports } from "@/server/moderation/service";

export async function POST(request: Request) {
  return apiResponse(async () => moderationReportV19Schema.parse(await createModerationReport(getDb(), {
    reporterId: await requireUserId(request),
    input: await parseJson(request, createModerationReportInput),
  })));
}
/** Operator queue. The service re-checks operator authority next to the database read. */
export async function GET(request: Request) {
  return apiResponse(async () => moderationReportV19Schema.array().parse(
    await listModerationReports(getDb(), await requireUserId(request)),
  ));
}
