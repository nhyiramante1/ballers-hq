import { playerSummarySchema } from "@campus-ball/shared";
import { apiResponse, requireUserId } from "@/server/http";
import { createPlayerService } from "@/server/player/service";

export async function GET(request: Request) {
  return apiResponse(async () => {
    await requireUserId(request);
    return playerSummarySchema.array().parse(await createPlayerService().list());
  });
}
