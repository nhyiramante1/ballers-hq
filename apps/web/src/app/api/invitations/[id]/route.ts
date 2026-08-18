import { getDb } from "@campus-ball/db";
import { respondToInvitationInput } from "@campus-ball/shared";
import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { respondToInvitation } from "@/server/squad/invitations";

/**
 * `POST /api/invitations/{id}` — accept or decline — CV-77.
 *
 * `POST` rather than `PATCH`: answering is not editing a resource, it is the one thing an
 * invitation is for, and the body carries which answer.
 *
 * The service refuses somebody else's invitation with `not_found` rather than a permission
 * error — confirming that an id exists is itself a leak, which is the reasoning the board
 * already applied to match reads by a non-member.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const { id } = await params;
    const input = await parseJson(request, respondToInvitationInput);
    await respondToInvitation(getDb(), {
      invitationId: parseId(id),
      userId,
      accept: input.accept,
    });
    return { ok: true };
  });
}
