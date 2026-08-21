import { getDb } from "@campus-ball/db";
import { renameSquadInput, squadSchema } from "@campus-ball/shared";
import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { archiveSquad, renameSquad } from "@/server/squad/maintenance";

type RouteContext = { params: Promise<{ id: string }> };

/** Owner-only display-name change. The squad handle remains its stable identity. */
export async function PATCH(request: Request, context: RouteContext) {
  return apiResponse(async () => {
    const ownerId = await requireUserId(request);
    const squadId = parseId((await context.params).id);
    const input = await parseJson(request, renameSquadInput);
    return squadSchema.parse(await renameSquad(getDb(), { squadId, ownerId, input }));
  });
}

/** One-way V1 archive; memberships, matches, ratings, and history remain intact. */
export async function DELETE(request: Request, context: RouteContext) {
  return apiResponse(async () => {
    const ownerId = await requireUserId(request);
    const squadId = parseId((await context.params).id);
    return squadSchema.parse(await archiveSquad(getDb(), { squadId, ownerId }));
  });
}
