import {
  createMatchInput,
  matchDetailSchema,
  matchSummarySchema,
} from "@campus-ball/shared";
import { apiResponse, parseJson, requireUserId } from "@/server/http";
import { createMatchService } from "@/server/match/service";

export async function GET(request: Request) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    return matchSummarySchema.array().parse(await createMatchService().list(
      userId, request.headers.has("X-Client-Build"), request.headers.has("X-Client-Build"),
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
