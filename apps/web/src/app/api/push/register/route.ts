import { getDb } from "@campus-ball/db";
import { pushTokenRegistrationSchema, registerPushTokenInput } from "@campus-ball/shared/contract";
import { apiResponse, parseJson, requireUserId } from "@/server/http";
import { registerPushToken } from "@/server/push/service";

/**
 * `POST /api/push/register` — the route the contract has declared since before anything
 * could reach it.
 *
 * `routes.registerPushToken` and `registerPushTokenInput` were both already in
 * `contract.ts` with no server behind them and no client in front, which is the same shape
 * CB-24 found twice elsewhere. This is the server half.
 */
export async function POST(request: Request) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const input = await parseJson(request, registerPushTokenInput);
    return pushTokenRegistrationSchema.parse(
      await registerPushToken(getDb(), { userId, input }),
    );
  });
}
