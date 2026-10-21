import {
  createMatchInput,
  matchDetailSchema,
  matchSummarySchema,
} from "@campus-ball/shared";
import { apiResponse, parseJson, requireUserId } from "@/server/http";
import { createMatchService } from "@/server/match/service";
import { supportsBuild20, supportsSocialPlatform } from "@/server/client-build";
import { matchReadResponse } from '@/server/match/read-validator';

export async function GET(request: Request) {
  return matchReadResponse(request, async userId => {
    const build20 = supportsBuild20(request);
    return matchSummarySchema.array().parse(await createMatchService().list(
      userId, build20, build20, supportsSocialPlatform(request),
    ));
  });
}

export async function POST(request: Request) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const input = await parseJson(request, createMatchInput);
    return matchDetailSchema.parse(await createMatchService().create(input, userId));
  });
}
