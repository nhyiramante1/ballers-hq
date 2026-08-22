import { getDb } from "@campus-ball/db";
import { userBlockSchema } from "@campus-ball/shared";
import { z } from "zod";

import { apiResponse, parseId, requireUserId } from "@/server/http";
import { blockUser, unblockUser } from "@/server/moderation/service";

const okSchema = z.object({ ok: z.boolean() });
type Context = { params: Promise<{ userId: string }> };

export async function PUT(request: Request, { params }: Context) {
  return apiResponse(async () => userBlockSchema.parse(await blockUser(getDb(), {
    blockerId: await requireUserId(request),
    blockedUserId: parseId((await params).userId),
  })));
}

export async function DELETE(request: Request, { params }: Context) {
  return apiResponse(async () => {
    await unblockUser(getDb(), {
      blockerId: await requireUserId(request),
      blockedUserId: parseId((await params).userId),
    });
    return okSchema.parse({ ok: true });
  });
}

