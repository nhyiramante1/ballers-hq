import { and, eq, inArray } from "drizzle-orm";
import { pushTokens, type Db } from "@campus-ball/db";
import type { ApnsSender, PushNotification } from "../push/apns";
import {
  cancellationNotification,
  transferNotification,
  type DeleteAccountEffects,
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
  outcome: DeleteAccountEffects,
): Promise<DeletionNotifyResult> {
  if (!sender) return { sent: 0, failed: 0 };
  // Bound once so the closure below needs no non-null assertion to see what the guard proved.
  const send = sender;
  let sent = 0;
  let failed = 0;

  /**
   * **The lookup is inside the guard, not outside it.** An earlier version wrapped only the
   * APNs call while `devicesFor`'s query ran bare — so this function's promise that a failure
   * cannot surface as a failed deletion was, in OG's words, claimed and half provided. A
   * database hiccup reading push tokens would have 500'd a deletion that had already
   * committed. Everything that can throw per entry is now inside one `try`.
   */
  async function deliver(userIds: readonly string[], build: () => PushNotification) {
    try {
      const tokens = await devicesFor(db, userIds);
      if (tokens.length === 0) return;
      const results = await send(tokens, build());
      sent += results.filter((result) => result.outcome === "delivered").length;
      failed += results.filter((result) => result.outcome !== "delivered").length;
    } catch {
      // Undeliverable is not undone. The account is gone either way.
      failed += 1;
    }
  }

  /**
   * **The new host is notified individually rather than in a fan-out**, because the copy is
   * addressed to them specifically: they are being told they now hold a ball they did not
   * create. A batch would have to say something vaguer to be true for everybody.
   */
  for (const entry of outcome.transferred) {
    await deliver([entry.newHostId], () => transferNotification(entry.slug, entry.venueName));
  }

  for (const entry of outcome.cancelled) {
    await deliver(entry.notifyUserIds, () =>
      cancellationNotification(entry.slug, entry.venueName));
  }

  return { sent, failed };
}
