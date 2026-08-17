import { and, eq, inArray } from "drizzle-orm";
import { pushTokens, type Db } from "@campus-ball/db";
import type { ApnsSender, DeviceResult } from "../push/apns";
import {
  cancellationNotification,
  transferNotification,
  type DeleteAccountOutcome,
} from "./delete";

/**
 * Telling the people a deletion affected — CV-57, sub-decision 1's second half.
 *
 * **Outside the transaction, and after it commits.** A network call inside `deleteAccount`
 * would hold a row lock for the length of an APNs round trip, and a failure would roll back a
 * deletion the person has already been told succeeded. The order is deliberate: the durable
 * change lands first, and notification is best-effort on top of it.
 *
 * **Failures are swallowed for the reason `sendReminderPush` swallows them.** A throw here
 * would surface as a failed deletion to somebody whose account is already gone, which is a
 * worse lie than an undelivered notification.
 */

/** iOS only, matching `reminderRecipients` — Android registrations wait on their own transport. */
async function devicesFor(db: Db, userIds: readonly string[]): Promise<string[]> {
  if (userIds.length === 0) return [];
  const rows = await db.select({ token: pushTokens.token }).from(pushTokens)
    .where(and(inArray(pushTokens.userId, [...userIds]), eq(pushTokens.platform, "ios")));
  return rows.map((row) => row.token);
}

export type DeletionNotifyResult = { sent: number; failed: number };

export async function notifyAccountDeletion(
  db: Db,
  sender: ApnsSender | null,
  outcome: DeleteAccountOutcome,
): Promise<DeletionNotifyResult> {
  if (!sender) return { sent: 0, failed: 0 };
  let sent = 0;
  let failed = 0;

  /**
   * **The new host is notified individually rather than in a fan-out**, because the copy is
   * addressed to them specifically: they are being told they now hold a ball they did not
   * create. A batch would have to say something vaguer to be true for everybody.
   */
  for (const entry of outcome.transferred) {
    const tokens = await devicesFor(db, [entry.newHostId]);
    const results = await sender(tokens, transferNotification(entry.slug, entry.venueName))
      .catch((): DeviceResult[] => []);
    sent += results.filter((result) => result.outcome === "delivered").length;
    failed += results.filter((result) => result.outcome !== "delivered").length;
  }

  for (const entry of outcome.cancelled) {
    const tokens = await devicesFor(db, entry.notifyUserIds);
    const results = await sender(tokens, cancellationNotification(entry.slug, entry.venueName))
      .catch((): DeviceResult[] => []);
    sent += results.filter((result) => result.outcome === "delivered").length;
    failed += results.filter((result) => result.outcome !== "delivered").length;
  }

  return { sent, failed };
}
