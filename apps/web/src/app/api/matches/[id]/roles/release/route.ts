import { claimRoleInput, matchDetailSchema } from "@campus-ball/shared";
import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { createMatchService } from "@/server/match/service";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const input = await parseJson(request, claimRoleInput);
    const { id: rawId } = await params;
    const id = parseId(rawId);
    return matchDetailSchema.parse(await createMatchService().releaseRole(id, input, userId));
  });
}
