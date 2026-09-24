import { getDb } from "@campus-ball/db";
import { pitchClashInput, pitchClashSchema } from "@campus-ball/shared";
import { apiResponse, parseJson, requireUserId } from "@/server/http";
import { findPitchClashes } from "@/server/match/pitch-clash";

export async function POST(request: Request) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const input = await parseJson(request, pitchClashInput);
    return pitchClashSchema.array().parse(await findPitchClashes(getDb(), userId, input));
  });
}
