import { getDb } from "@campus-ball/db";
import { squadSchema, updateSquadVisibilityInput } from "@campus-ball/shared";
import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { notifySquadVisibilityChanged } from "@/server/push/squad-events";
import { bestEffortApnsSender } from "@/server/push/runtime";
import { updateSquadVisibility } from "@/server/squad/maintenance";

/** Owner/manager update of squad discovery and admission, followed by a best-effort notice. */
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiResponse(async () => {
    const actorId = await requireUserId(request);
    const squadId = parseId((await params).id);
    const input = await parseJson(request, updateSquadVisibilityInput);
    const db = getDb();
    const outcome = await updateSquadVisibility(db, { squadId, actorId, input });
    if (outcome.notification) {
      await notifySquadVisibilityChanged(
        db,
        bestEffortApnsSender(),
        outcome.notification,
      );
    }
    return squadSchema.parse(outcome.squad);
  });
}
