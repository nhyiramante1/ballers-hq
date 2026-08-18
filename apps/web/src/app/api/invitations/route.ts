import { getDb } from "@campus-ball/db";
import { squadInvitationSchema } from "@campus-ball/shared";
import { apiResponse, requireUserId } from "@/server/http";
import { listMyInvitations } from "@/server/squad/invitations";

/**
 * `GET /api/invitations` — the squad invitations waiting on you — CV-77.
 *
 * **Viewer-scoped with no id in the path**, the same shape `/api/me` uses: there is no version of
 * this route that reads somebody else's invitations, because the route cannot express one.
 */
export async function GET(request: Request) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    return squadInvitationSchema.array().parse(await listMyInvitations(getDb(), userId));
  });
}
