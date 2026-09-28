import { playerSummarySchema } from "@campus-ball/shared";
import { apiResponse, parseId, requireUserId } from "@/server/http";
import { createPlayerService } from "@/server/player/service";
import { supportsSocialPlatform } from "@/server/client-build";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiResponse(async () => {
    const viewerId = await requireUserId(request);
    const { id: rawId } = await params;
    return playerSummarySchema.parse(await createPlayerService().get(
      parseId(rawId), viewerId, supportsSocialPlatform(request),
    ));
  });
}
