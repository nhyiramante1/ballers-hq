import { getDb } from "@campus-ball/db";
import { userBlockSchema } from "@campus-ball/shared";

import { apiResponse, requireUserId } from "@/server/http";
import { listUserBlocks } from "@/server/moderation/service";

export async function GET(request: Request) {
  return apiResponse(async () => userBlockSchema.array().parse(
    await listUserBlocks(getDb(), await requireUserId(request)),
  ));
}

