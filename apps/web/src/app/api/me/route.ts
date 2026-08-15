import { playerSummarySchema } from "@campus-ball/shared";
import { apiResponse, requireUserId } from "@/server/http";
import { createPlayerService } from "@/server/player/service";

export async function GET(request: Request) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    return playerSummarySchema.parse(await createPlayerService().get(userId));
  });
}
