import { createMatchInput, matchDetailSchema } from "@campus-ball/shared";
import { apiResponse, parseJson, requireUserId } from "@/server/http";
import { createMatchService } from "@/server/match/service";

// Dedicated path makes older servers refuse rather than silently strip the label.
export async function POST(request: Request) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const input = await parseJson(request, createMatchInput.extend({
      opponentName: createMatchInput.shape.opponentName.unwrap().unwrap(),
    }));
    return matchDetailSchema.parse(await createMatchService().create(input, userId));
  });
}
