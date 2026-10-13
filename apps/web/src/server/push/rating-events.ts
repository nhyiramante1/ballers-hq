import { and, eq, gte, isNotNull, or } from "drizzle-orm";
import {
  events,
  matchMvpAwards,
  matchPlayers,
  matches,
  ratingHistory,
  type Db,
} from "@campus-ball/db";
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
 * Tells players who can open the match and see a revealed result.
 *
 * `rating_history` is written in the reveal transaction immediately before this runs. Using
 * it as the rating recipient source keeps the notification's promise identical to the read
 * surface: fewer than `MIN_RATERS_TO_APPLY` stays silent. When the same reveal transaction
 * materializes an MVP award, every attended account player can see that result, so they join the
 * recipient set. Scores, vote totals, winner names, and rater identities deliberately never enter
 * the notification payload, because lock-screen previews are not private.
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
    const [award] = await db.select({ id: matchMvpAwards.id }).from(matchMvpAwards)
      .where(eq(matchMvpAwards.matchId, matchId))
      .limit(1);
    const mvpRows = award
      ? await db.select({
          userId: matchPlayers.userId,
          slug: matches.slug,
        }).from(matchPlayers)
          .innerJoin(matches, eq(matches.id, matchPlayers.matchId))
          .where(and(
            eq(matchPlayers.matchId, matchId),
            isNotNull(matchPlayers.userId),
            eq(matchPlayers.isVerified, true),
            or(isNotNull(matchPlayers.checkedInAt), eq(matchPlayers.attendance, "present")),
          ))
      : [];
    const ratingRecipients = new Set(rows.map((row) => row.userId));
    const mvpRecipients = new Set(mvpRows.flatMap((row) => row.userId ? [row.userId] : []));
    const recipients = new Set([...ratingRecipients, ...mvpRecipients]);
    const slug = rows[0]?.slug ?? mvpRows[0]?.slug;
    let delivery: PushDeliveryResult = { sent: 0, failed: 0, retired: 0 };
    const send = async (userIds: string[], title: string, body: string) => {
      if (!slug || userIds.length === 0) return;
      const next = await sendMatchNotification(db, sender, userIds, { title, body, slug }, { matchId });
      delivery = {
        sent: delivery.sent + next.sent,
        failed: delivery.failed + next.failed,
        retired: delivery.retired + next.retired,
      };
    };
    const both = [...ratingRecipients].filter((userId) => mvpRecipients.has(userId));
    await send(
      both,
      "Your ratings and MVP are ready",
      "Your match ratings and MVP result are now available. Tap to see the match.",
    );
    await send(
      [...mvpRecipients].filter((userId) => !ratingRecipients.has(userId)),
      "Match MVP is ready",
      "The match MVP result is now available. Tap to see the match.",
    );
    await send(
      [...ratingRecipients].filter((userId) => !mvpRecipients.has(userId)),
      "Your ratings are ready",
      "Your match ratings are now available. Tap to see your result.",
    );
    result = { eligiblePlayers: recipients.size, configured, ...delivery };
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
