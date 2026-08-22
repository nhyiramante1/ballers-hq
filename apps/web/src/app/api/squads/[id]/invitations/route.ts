import { getDb } from "@campus-ball/db";
import { z } from "zod";
import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { squadPendingInvitationSchema } from "@campus-ball/shared";
import { inviteToSquad, listSquadPendingInvitations } from "@/server/squad/invitations";

/**
 * `POST /api/squads/{id}/invitations` — ask somebody into a squad — CV-77.
 *
 * **Only a member may invite**, enforced in the transaction rather than here: a squad is not a
 * mailing list somebody outside it can add people to.
 *
 * The body is declared locally rather than in the contract because it is one id and no client
 * type needs it — the frozen-file authorisation covered the invitation *shape* and the routes,
 * and spending it on a one-field input would have widened the amendment for nothing.
 */
const inviteInput = z.object({ inviteeId: z.string().uuid() });

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return apiResponse(async () => {
    const viewerId = await requireUserId(request);
    const { id } = await params;
    return squadPendingInvitationSchema.array().parse(await listSquadPendingInvitations(getDb(), {
      squadId: parseId(id),
      viewerId,
    }));
  });
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return apiResponse(async () => {
    const inviterId = await requireUserId(request);
    const { id } = await params;
    const input = await parseJson(request, inviteInput);
    await inviteToSquad(getDb(), {
      squadId: parseId(id),
      inviterId,
      inviteeId: input.inviteeId,
    });
    return { ok: true };
  });
}
