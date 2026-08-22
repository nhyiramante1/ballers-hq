import { getDb } from "@campus-ball/db";
import { squadMemberSchema, updateSquadMemberRoleInput } from "@campus-ball/shared";

import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { removeSquadMember, updateSquadMemberRole } from "@/server/squad/member-management";

type Context = { params: Promise<{ id: string; userId: string }> };

export async function PATCH(request: Request, { params }: Context) {
  return apiResponse(async () => {
    const actorId = await requireUserId(request);
    const path = await params;
    const input = await parseJson(request, updateSquadMemberRoleInput);
    return squadMemberSchema.array().parse(await updateSquadMemberRole(getDb(), {
      squadId: parseId(path.id),
      userId: parseId(path.userId),
      actorId,
      role: input.role,
    }));
  });
}

export async function DELETE(request: Request, { params }: Context) {
  return apiResponse(async () => {
    const actorId = await requireUserId(request);
    const path = await params;
    return squadMemberSchema.array().parse(await removeSquadMember(getDb(), {
      squadId: parseId(path.id),
      userId: parseId(path.userId),
      actorId,
    }));
  });
}
