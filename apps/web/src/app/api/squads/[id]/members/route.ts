import { getDb } from "@campus-ball/db";
import { squadMemberSchema } from "@campus-ball/shared";

import { apiResponse, parseId, requireUserId } from "@/server/http";
import { listSquadMembers } from "@/server/squad/member-management";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return apiResponse(async () => {
    const viewerId = await requireUserId(request);
    const squadId = parseId((await params).id);
    return squadMemberSchema.array().parse(await listSquadMembers(getDb(), { squadId, viewerId }));
  });
}
