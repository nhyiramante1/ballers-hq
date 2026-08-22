import { getDb } from "@campus-ball/db";
import { moderationEnforcementInput } from "@campus-ball/shared";
import { z } from "zod";

import { apiResponse, parseId, parseJson, requireUserId } from "@/server/http";
import { setUserSuspension } from "@/server/moderation/service";

const okSchema = z.object({ ok: z.boolean() });
type Context = { params: Promise<{ userId: string }> };

export async function PATCH(request: Request, { params }: Context) {
  return apiResponse(async () => {
    await setUserSuspension(getDb(), {
      operatorId: await requireUserId(request),
      userId: parseId((await params).userId),
      input: await parseJson(request, moderationEnforcementInput),
    });
    return okSchema.parse({ ok: true });
  });
}

