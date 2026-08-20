import { and, eq, inArray, lte } from "drizzle-orm";
import { profiles, pushTokens, type Db } from "@campus-ball/db";
import type { ApnsSender, PushNotification } from "./apns";

export type PushDeliveryResult = { sent: number; failed: number; retired: number };

/** The shared recipient gate: live profile, opted in, and registered for Apple's transport. */
export async function enabledIosDevices(
  db: Db,
  userIds: readonly string[],
): Promise<{ token: string; lastSeenAt: Date }[]> {
  const uniqueUserIds = [...new Set(userIds)];
  if (uniqueUserIds.length === 0) return [];
  return db.select({ token: pushTokens.token, lastSeenAt: pushTokens.lastSeenAt })
    .from(pushTokens)
    .innerJoin(profiles, eq(profiles.userId, pushTokens.userId))
    .where(and(
      inArray(pushTokens.userId, uniqueUserIds),
      eq(pushTokens.platform, "ios"),
      eq(profiles.matchNotificationsEnabled, true),
    ));
}

/** Best-effort post-commit delivery, including guarded retirement of dead tokens. */
export async function sendMatchNotification(
  db: Db,
  sender: ApnsSender | null,
  userIds: readonly string[],
  notification: PushNotification,
): Promise<PushDeliveryResult> {
  if (!sender) return { sent: 0, failed: 0, retired: 0 };
  try {
    const devices = await enabledIosDevices(db, userIds);
    if (devices.length === 0) return { sent: 0, failed: 0, retired: 0 };
    const results = await sender(devices.map((device) => device.token), notification);
    const seenAt = new Map(devices.map((device) => [device.token, device.lastSeenAt]));
    let retired = 0;
    for (const result of results) {
      if (result.outcome !== "retire_token") continue;
      const snapshot = seenAt.get(result.token);
      if (!snapshot) continue;
      const removed = await db.delete(pushTokens)
        .where(and(eq(pushTokens.token, result.token), lte(pushTokens.lastSeenAt, snapshot)))
        .returning({ token: pushTokens.token });
      retired += removed.length;
    }
    return {
      sent: results.filter((result) => result.outcome === "delivered").length,
      failed: results.filter((result) => result.outcome === "failed").length,
      retired,
    };
  } catch {
    // The durable action has already committed; notification failure cannot undo it.
    return { sent: 0, failed: 1, retired: 0 };
  }
}
