import {
  deleteWebPushSubscriptionInputSchema,
  deleteWebPushSubscriptionOutcomeSchema,
  webPushSubscriptionInputSchema,
  webPushSubscriptionRegistrationSchema,
} from "@campus-ball/shared/contract";
import { getDb } from "@campus-ball/db";

import { apiResponse, parseJson, requireUserId } from "@/server/http";
import {
  deleteWebPushSubscription,
  registerWebPushSubscription,
} from "@/server/push/web-subscriptions";

/** Idempotent startup refresh and first registration share the same upsert. */
export async function POST(request: Request) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const input = await parseJson(request, webPushSubscriptionInputSchema);
    return webPushSubscriptionRegistrationSchema.parse(await registerWebPushSubscription(getDb(), {
      userId,
      input,
      userAgent: request.headers.get("user-agent"),
    }));
  });
}

/** Session identity is the owner; no request can name another account. */
export async function DELETE(request: Request) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const input = await parseJson(request, deleteWebPushSubscriptionInputSchema);
    return deleteWebPushSubscriptionOutcomeSchema.parse(await deleteWebPushSubscription(getDb(), {
      userId,
      endpoint: input.endpoint,
    }));
  });
}
