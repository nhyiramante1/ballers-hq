import { getDb } from "@campus-ball/db";
import { ratePlayerInput, ratingSubmissionSchema } from "@campus-ball/shared";
import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { submitRating } from "@/server/rating/service";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; playerId: string }> },
) {
  return apiResponse(async () => {
    const raterId = await requireUserId(request);
    const { id: rawId, playerId: rawPlayerId } = await params;
    const matchId = parseId(rawId);
    const playerId = parseId(rawPlayerId);
    const input = await parseJson(request, ratePlayerInput);
    return ratingSubmissionSchema.parse(await submitRating(getDb(), {
      matchId,
      playerId,
      raterId,
      input,
    }));
  });
}
