import { checkInInput, matchDetailSchema } from "@campus-ball/shared";
import { getDb } from "@campus-ball/db";
import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { checkIn } from "@/server/match/check-in";
import { createMatchService } from "@/server/match/service";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const input = await parseJson(request, checkInInput);
    const { id: rawId } = await params;
    const id = parseId(rawId);
    const decision = await checkIn(getDb(), { matchId: id, userId, input });
    return matchDetailSchema.parse({
      ...await createMatchService().get(id, userId),
      checkInVerificationSkipped: decision.verificationSkipped,
    });
  });
}
