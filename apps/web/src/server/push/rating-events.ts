import { and, eq, gte } from "drizzle-orm";
import { events, matches, ratingHistory, type Db } from "@campus-ball/db";
import { MIN_RATERS_TO_APPLY } from "@campus-ball/shared";
import type { ApnsSender } from "./apns";
import { sendMatchNotification, type PushDeliveryResult } from "./transactional";

export type RatingRevealPushResult = PushDeliveryResult & {
  eligiblePlayers: number;
  configured: boolean;
};

const failed = (configured: boolean): RatingRevealPushResult => ({
  eligiblePlayers: 0,
  configured,
  sent: 0,
  failed: 1,
  retired: 0,
});

/**
 * Tells only players who can open the match and see a rating figure.
 *
 * `rating_history` is written in the reveal transaction immediately before this runs. Using
 * it as the recipient source keeps the notification's promise identical to the read surface:
 * fewer than `MIN_RATERS_TO_APPLY` stays silent. The score and rater identities deliberately
 * never enter the notification payload, because lock-screen previews are not private.
 */
export async function notifyRatingsRevealed(
  db: Db,
  sender: ApnsSender | null,
  matchId: string,
): Promise<RatingRevealPushResult> {
  const configured = sender !== null;
  let result: RatingRevealPushResult;
  try {
    const rows = await db.select({
      userId: ratingHistory.userId,
      slug: matches.slug,
    }).from(ratingHistory)
      .innerJoin(matches, eq(matches.id, ratingHistory.matchId))
      .where(and(
        eq(ratingHistory.matchId, matchId),
        gte(ratingHistory.raterCount, MIN_RATERS_TO_APPLY),
      ));
    const slug = rows[0]?.slug;
    const delivery = slug
      ? await sendMatchNotification(db, sender, rows.map((row) => row.userId), {
          title: "Your ratings are ready",
          body: "Your match ratings are now available. Tap to see your result.",
          slug,
        }, { matchId })
      : { sent: 0, failed: 0, retired: 0 };
    result = { eligiblePlayers: rows.length, configured, ...delivery };
  } catch {
    // Revealing ratings is the durable action. A notification failure cannot roll it back or
    // make a QStash retry safe: that retry sees `already_revealed` and must remain silent.
    result = failed(configured);
  }

  try {
    await db.insert(events).values({
      kind: "notification.ratings_revealed.delivery",
      matchId,
      payload: result,
    });
  } catch {
    console.error("[push] Failed to record rating reveal delivery event", {
      matchId,
      configured,
      sent: result.sent,
      failed: result.failed,
    });
  }
  return result;
}
