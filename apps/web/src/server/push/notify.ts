import { and, eq, inArray } from "drizzle-orm";
import { matchPlayers, matches, pushTokens, venues, type Db } from "@campus-ball/db";
import { LOCALE, TIMEZONE } from "@campus-ball/shared/config";
import { countsAsConfirmed } from "@campus-ball/shared/match-rules";
import type { ReminderKind } from "@campus-ball/shared/reminders";
import type { ApnsSender, PushNotification } from "./apns";

/**
 * Turning a due reminder into notifications on real lock screens — CB-14 part 3.
 *
 * The scheduler, the disposition and the transport all existed before this; nothing joined
 * them, so every reminder this product has ever fired wrote an event row and reached nobody.
 */

/**
 * What each reminder says, or `null` for the one that says nothing.
 *
 * **`attendance_close` deliberately sends no push.** It is the job that marks people absent,
 * and the only copy worth sending would name that outcome to the person it happened to —
 * which is a product decision the owner has not made, and the wrong guess is a notification
 * telling somebody they were a no-show when a vouch is about to correct it. The row it
 * writes and the screen CV-35 built are the surface for that today; a push here needs a
 * decision first.
 */
export function reminderNotification(
  kind: ReminderKind,
  match: { slug: string; venueName: string; kickoffAt: Date },
): PushNotification | null {
  const time = new Intl.DateTimeFormat(LOCALE, {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: TIMEZONE,
  }).format(match.kickoffAt);

  if (kind === "reconfirm_2h") {
    return {
      title: "Ball in 2 hours",
      // Names the place and the time rather than asking a question the notification cannot
      // answer: the tap target is the match screen, where the answer actually lives.
      body: `${match.venueName} at ${time}. Still in?`,
      slug: match.slug,
    };
  }
  if (kind === "final_20m") {
    return {
      title: "Kickoff in 20 minutes",
      body: `${match.venueName} at ${time}. Check in when you get there.`,
      slug: match.slug,
    };
  }
  return null;
}

/**
 * The devices to reach for a match: every **confirmed** player who has registered one.
 *
 * `countsAsConfirmed` rather than a hand-written filter — CN-16 consolidated that rule, and
 * a reminder sent to a waitlisted player would tell somebody with no place that their ball
 * is in two hours. Guests without accounts have no `userId` and therefore no device, which
 * falls out of the join rather than needing a branch.
 */
export async function reminderRecipients(db: Db, matchId: string): Promise<string[]> {
  const roster = await db
    .select({
      userId: matchPlayers.userId,
      rsvp: matchPlayers.rsvp,
      isVerified: matchPlayers.isVerified,
    })
    .from(matchPlayers)
    .where(eq(matchPlayers.matchId, matchId));

  const userIds = roster
    .filter(countsAsConfirmed)
    .flatMap((player) => (player.userId ? [player.userId] : []));
  if (userIds.length === 0) return [];

  /**
   * **iOS only, and the filter is not cosmetic.** `push_tokens.platform` and the contract
   * both admit `android`, and the first version of this function selected only the token —
   * so an Android registration was handed to Apple's transport, refused, and then *deleted*
   * by the retirement path. A blocker Codex New raised, found by a real-database mutation.
   *
   * Android rows are left intact for their own transport rather than filtered out of the
   * table: CV-44 has just made app links work there, and FCM is the piece that is missing,
   * not the registrations.
   */
  const devices = await db
    .select({ token: pushTokens.token })
    .from(pushTokens)
    .where(and(inArray(pushTokens.userId, userIds), eq(pushTokens.platform, "ios")));
  return devices.map((device) => device.token);
}

export type ReminderPushResult = {
  sent: number;
  failed: number;
  retired: number;
};

/**
 * Sends one due reminder, and retires the tokens Apple says are dead.
 *
 * **Called only on `due`.** `duplicate` is a QStash retry of a reminder already delivered
 * and `skipped` is a match the reminder no longer applies to — both mean no send, which is
 * the binding note from part 2b's review. Enforced by the caller rather than here, and
 * asserted in this module's tests, because a sender that decides for itself whether it was
 * already called is the guard `recordReminderDue` already provides transactionally.
 *
 * **Failures are swallowed rather than thrown**, and that is the interesting decision. A
 * throw would 500 the webhook, QStash would retry, and `recordReminderDue` would answer
 * `duplicate` — so the retry sends nothing and the only effect is a failed delivery recorded
 * as an error. Worse, if some devices succeeded before the throw, a retry that *did* send
 * would double-notify them. Under-delivering to one device is a smaller failure than
 * notifying a squad twice, which is what makes people turn notifications off.
 */
export async function sendReminderPush(
  db: Db,
  args: { matchId: string; kind: ReminderKind; sender: ApnsSender },
): Promise<ReminderPushResult> {
  const [row] = await db
    .select({ slug: matches.slug, kickoffAt: matches.kickoffAt, venueName: venues.name })
    .from(matches)
    .innerJoin(venues, eq(venues.id, matches.venueId))
    .where(eq(matches.id, args.matchId));
  if (!row) return { sent: 0, failed: 0, retired: 0 };

  const notification = reminderNotification(args.kind, row);
  if (!notification) return { sent: 0, failed: 0, retired: 0 };

  const deviceTokens = await reminderRecipients(db, args.matchId);
  const results = await args.sender(deviceTokens, notification);

  const dead = results.filter((result) => result.outcome === "retire_token").map((r) => r.token);
  if (dead.length > 0) {
    await db.delete(pushTokens).where(inArray(pushTokens.token, dead));
  }
  for (const result of results) {
    if (result.outcome === "failed") {
      // Logged with Apple's own reason, because a status alone has already cost this project
      // a diagnosis once.
      console.error("[push] APNs refused a notification", {
        status: result.status,
        reason: result.reason,
      });
    }
  }

  return {
    sent: results.filter((result) => result.outcome === "delivered").length,
    failed: results.filter((result) => result.outcome === "failed").length,
    retired: dead.length,
  };
}
