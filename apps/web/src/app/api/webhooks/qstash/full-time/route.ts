import { getDb } from "@campus-ball/db";
import { apiResponse } from "@/server/http";
import { verifiedQStashBody } from "@/server/qstash/webhook";
import { qstashClientFromEnv } from "@/server/qstash/client";
import { handleFullTimeJob, parseFullTimeJob } from "@/server/qstash/full-time";

export async function POST(request: Request) {
  return apiResponse(async () => {
    const job = parseFullTimeJob(await verifiedQStashBody(request));
    return handleFullTimeJob(getDb(), qstashClientFromEnv(), job);
  });
}
