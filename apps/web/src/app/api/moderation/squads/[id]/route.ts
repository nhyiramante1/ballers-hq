import { getDb } from "@campus-ball/db";
import { moderationEnforcementInput } from "@campus-ball/shared";
import { z } from "zod";

import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { setSquadSuspension } from "@/server/moderation/service";

const okSchema = z.object({ ok: z.boolean() });
type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  return apiResponse(async () => {
    await setSquadSuspension(getDb(), {
      operatorId: await requireUserId(request),
      squadId: parseId((await params).id),
      input: await parseJson(request, moderationEnforcementInput),
    });
    return okSchema.parse({ ok: true });
  });
}

