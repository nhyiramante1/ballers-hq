import { getDb, profiles } from "@campus-ball/db";
import { eq } from "drizzle-orm";
import { pushTokenRegistrationSchema, registerPushTokenInput } from "@campus-ball/shared/contract";
import { apiResponse, parseJson, requireUserId } from "@/server/http";
import { registerPushToken } from "@/server/push/service";
import { bestEffortApnsSender } from "@/server/push/runtime";
import { flushPendingModeNotifications } from "@/server/push/transactional";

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
    const db = getDb();
    const clientBuild = request.headers.get("X-Client-Build");
    const registration = await registerPushToken(db, { userId, input, clientBuild });
    const [profile] = await db.select({ appMode: profiles.appMode }).from(profiles)
      .where(eq(profiles.userId, userId));
    // A newly registered device is another return door into pending traffic. Legacy devices
    // deliberately drain only the playing queue, regardless of the account's stored mode.
    await flushPendingModeNotifications(
      db,
      bestEffortApnsSender(),
      userId,
      clientBuild === null ? "playing" : profile?.appMode ?? "playing",
    );
    return pushTokenRegistrationSchema.parse(registration);
  });
}
