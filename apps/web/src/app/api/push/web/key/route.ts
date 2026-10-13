import { webPushPublicKeySchema } from "@campus-ball/shared/contract";

import { apiResponse } from "@/server/http";
import { webPushPublicConfig } from "@/server/push/web-subscriptions";

/** Public by design: PushManager needs this key before it can create a subscription. */
export async function GET() {
  return apiResponse(
    async () => webPushPublicKeySchema.parse(webPushPublicConfig()),
    { headers: { "cache-control": "no-store" } },
  );
}
