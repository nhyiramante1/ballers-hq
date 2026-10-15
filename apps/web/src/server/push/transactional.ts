import { and, asc, eq, inArray, lte } from "drizzle-orm";
import {
  matchPlayers,
  pendingModeNotifications,
  profiles,
  pushTokens,
  type Db,
} from "@campus-ball/db";
import { countsAsConfirmed } from "@campus-ball/shared/match-rules";
import type { AppMode, NotificationCategory } from "@campus-ball/shared";
import type { ApnsSender, PushNotification } from "./apns";

export type PushDeliveryResult = { sent: number; failed: number; retired: number };

export type ModeDevice = {
  userId: string;
  token: string;
  platform: "ios" | "android";
  clientBuild: string | null;
  appMode: AppMode;
  lastSeenAt: Date;
};

/** Transport-neutral preference gate. Every notification sender must pass its audience here. */
export async function eligibleNotificationUserIds(
  db: Pick<Db, "select">,
  userIds: readonly string[],
  category: NotificationCategory,
): Promise<string[]> {
  const uniqueUserIds = [...new Set(userIds)];
  if (uniqueUserIds.length === 0) return [];
  if (category === "required_service") return uniqueUserIds;
  const categoryColumn = {
    match_calls: profiles.matchCallsNotificationsEnabled,
    check_in: profiles.checkInNotificationsEnabled,
    squad_reach: profiles.squadReachNotificationsEnabled,
    results: profiles.resultsNotificationsEnabled,
    squad_admin: profiles.squadAdminNotificationsEnabled,
  }[category];
  const rows = await db.select({ userId: profiles.userId }).from(profiles).where(and(
    inArray(profiles.userId, uniqueUserIds),
    eq(profiles.matchNotificationsEnabled, true),
    eq(categoryColumn, true),
  ));
  return rows.map((row) => row.userId);
}

/** The shared recipient gate followed by Apple's transport selection. */
export async function enabledIosDevices(
  db: Db,
  userIds: readonly string[],
  category: NotificationCategory,
): Promise<{ token: string; lastSeenAt: Date }[]> {
  const eligibleUserIds = await eligibleNotificationUserIds(db, userIds, category);
  if (eligibleUserIds.length === 0) return [];
  return db.select({ token: pushTokens.token, lastSeenAt: pushTokens.lastSeenAt })
    .from(pushTokens)
    .where(and(inArray(pushTokens.userId, eligibleUserIds), eq(pushTokens.platform, "ios")));
}

async function retireRejectedTokens(
  db: Db,
  devices: readonly { token: string; lastSeenAt: Date }[],
  results: Awaited<ReturnType<ApnsSender>>,
): Promise<number> {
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
  return retired;
}

async function deliverToDevices(
  db: Db,
  sender: ApnsSender | null,
  devices: readonly { token: string; lastSeenAt: Date }[],
  notification: PushNotification,
): Promise<PushDeliveryResult> {
  if (!sender || devices.length === 0) return { sent: 0, failed: 0, retired: 0 };
  const results = await sender(devices.map((device) => device.token), notification);
  return {
    sent: results.filter((result) => result.outcome === "delivered").length,
    failed: results.filter((result) => result.outcome === "failed").length,
    retired: await retireRejectedTokens(db, devices, results),
  };
}

/** Best-effort post-commit delivery, including guarded retirement of dead tokens. */
export async function sendAppNotification(
  db: Db,
  sender: ApnsSender | null,
  userIds: readonly string[],
  notification: PushNotification,
  options: { category: NotificationCategory },
): Promise<PushDeliveryResult> {
  if (!sender) return { sent: 0, failed: 0, retired: 0 };
  try {
    const devices = await enabledIosDevices(db, userIds, options.category);
    return await deliverToDevices(db, sender, devices, notification);
  } catch {
    return { sent: 0, failed: 1, retired: 0 };
  }
}

async function modeDevices(db: Db, userIds: readonly string[]): Promise<ModeDevice[]> {
  const uniqueUserIds = [...new Set(userIds)];
  if (uniqueUserIds.length === 0) return [];
  return db.select({
    userId: pushTokens.userId,
    token: pushTokens.token,
    platform: pushTokens.platform,
    clientBuild: pushTokens.clientBuild,
    appMode: profiles.appMode,
    lastSeenAt: pushTokens.lastSeenAt,
  }).from(pushTokens)
    .innerJoin(profiles, eq(profiles.userId, pushTokens.userId))
    .where(and(
      inArray(pushTokens.userId, uniqueUserIds),
    ));
}

async function confirmedUsers(
  db: Db,
  matchId: string | undefined,
  userIds: readonly string[],
): Promise<Set<string>> {
  if (!matchId || userIds.length === 0) return new Set();
  const rows = await db.select({
    userId: matchPlayers.userId,
    rsvp: matchPlayers.rsvp,
    isVerified: matchPlayers.isVerified,
  }).from(matchPlayers).where(and(
    eq(matchPlayers.matchId, matchId),
    inArray(matchPlayers.userId, [...new Set(userIds)]),
  ));
  return new Set(rows.filter(countsAsConfirmed)
    .flatMap((row) => row.userId === null ? [] : [row.userId]));
}

export function deviceReceivesMode(
  device: ModeDevice,
  mode: AppMode,
  playingThisMatch: ReadonlySet<string>,
): boolean {
  if (mode === "playing" && playingThisMatch.has(device.userId)) return true;
  const effectiveMode: AppMode = device.clientBuild === null ? "playing" : device.appMode;
  return effectiveMode === mode;
}

async function queueSuppressed(
  db: Db,
  userIds: readonly string[],
  mode: AppMode,
  matchId: string | undefined,
  notification: PushNotification,
  category: Exclude<NotificationCategory, "required_service">,
): Promise<void> {
  if (userIds.length === 0 || notification.slug === undefined) return;
  await db.insert(pendingModeNotifications).values([...new Set(userIds)].map((userId) => ({
    userId,
    mode,
    matchId: matchId ?? null,
    title: notification.title,
    body: notification.body,
    slug: notification.slug,
    category,
  })));
}

/**
 * Match push with account-mode routing. A mode mismatch creates a durable pending row; it is
 * not treated as a failed APNs send. Confirmed players bypass only the playing-category mode
 * filter, which is the explicit "matches I am playing in" safety rule.
 */
export async function sendMatchNotification(
  db: Db,
  sender: ApnsSender | null,
  userIds: readonly string[],
  notification: PushNotification,
  options: { category: NotificationCategory; mode?: AppMode; matchId?: string },
): Promise<PushDeliveryResult> {
  const mode = options.mode ?? "playing";
  try {
    const uniqueUserIds = [...new Set(userIds)];
    if (uniqueUserIds.length === 0) return { sent: 0, failed: 0, retired: 0 };
    const allowedUserIds = await eligibleNotificationUserIds(db, uniqueUserIds, options.category);
    const [devices, players] = await Promise.all([
      modeDevices(db, allowedUserIds),
      confirmedUsers(db, options.matchId, allowedUserIds),
    ]);
    if (options.category === "required_service") {
      return await deliverToDevices(db, sender, devices.filter((device) => device.platform === "ios"), notification);
    }
    const optedIn = new Set(allowedUserIds);
    const eligible = devices.filter((device) =>
      device.platform === "ios" && deviceReceivesMode(device, mode, players));
    const usersWithEligibleDevice = new Set(eligible.map((device) => device.userId));
    await queueSuppressed(
      db,
      uniqueUserIds.filter((userId) => optedIn.has(userId) &&
        !usersWithEligibleDevice.has(userId) && !(mode === "playing" && players.has(userId))),
      mode,
      options.matchId,
      notification,
      options.category,
    );
    return await deliverToDevices(db, sender, eligible, { ...notification, mode });
  } catch {
    return { sent: 0, failed: 1, retired: 0 };
  }
}

/** Push the oldest waiting notifications for the mode the account has just entered. */
export async function flushPendingModeNotifications(
  db: Db,
  sender: ApnsSender | null,
  userId: string,
  mode: AppMode,
): Promise<PushDeliveryResult> {
  if (!sender) return { sent: 0, failed: 0, retired: 0 };
  try {
    const [devices, pending] = await Promise.all([
      modeDevices(db, [userId]),
      db.select().from(pendingModeNotifications).where(and(
        eq(pendingModeNotifications.userId, userId),
        eq(pendingModeNotifications.mode, mode),
      )).orderBy(asc(pendingModeNotifications.createdAt)).limit(50),
    ]);
    const eligible = devices.filter((device) =>
      device.platform === "ios" && deviceReceivesMode(device, mode, new Set()));
    if (eligible.length === 0) return { sent: 0, failed: 0, retired: 0 };
    const total = { sent: 0, failed: 0, retired: 0 };
    for (const row of pending) {
      const allowed = await eligibleNotificationUserIds(db, [userId], row.category);
      if (allowed.length === 0) {
        await db.delete(pendingModeNotifications).where(eq(pendingModeNotifications.id, row.id));
        continue;
      }
      const result = await deliverToDevices(db, sender, eligible, {
        title: row.title, body: row.body, slug: row.slug, mode,
      });
      total.sent += result.sent;
      total.failed += result.failed;
      total.retired += result.retired;
      if (result.sent > 0) {
        await db.delete(pendingModeNotifications).where(eq(pendingModeNotifications.id, row.id));
      }
    }
    return total;
  } catch {
    return { sent: 0, failed: 1, retired: 0 };
  }
}
