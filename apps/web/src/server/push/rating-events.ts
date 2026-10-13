import { and, eq, gte, inArray, isNull } from "drizzle-orm";
import {
  events,
  matches,
  profiles,
  ratingHistory,
  squadMembers,
  squads,
  type Db,
} from "@campus-ball/db";
import { MIN_RATERS_TO_APPLY } from "@campus-ball/shared";
import { loadResultCardData, withRating } from "../match/result-card";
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

const RESULTS_OUT_EVENT = "notification.results_out.delivery";

function resultsOutEventId(matchId: string): string {
  // One deterministic claim per match makes concurrent or retried workers at-most-once without
  // changing the production schema. The event table has its own UUID namespace, so using the
  // match UUID as this event's key cannot collide with the match row.
  return matchId;
}

async function notifySquadsResultsOut(
  db: Db,
  sender: ApnsSender | null,
  matchId: string,
  slug: string,
  personalRecipientIds: readonly string[],
): Promise<void> {
  const [match] = await db.select({
    homeSquadId: matches.squadId,
    awaySquadId: matches.awaySquadId,
    awayAcceptedAt: matches.awaySquadAcceptedAt,
  }).from(matches)
    .innerJoin(squads, eq(squads.id, matches.squadId))
    .where(and(eq(matches.id, matchId), isNull(squads.suspendedAt)));
  if (!match) return;

  const resultCard = await loadResultCardData(db, slug);
  if (!resultCard) return;
  const squadIds = [
    match.homeSquadId,
    ...(match.awaySquadId !== null && match.awayAcceptedAt !== null ? [match.awaySquadId] : []),
  ];
  const members = await db.select({ userId: squadMembers.userId })
    .from(squadMembers)
    .innerJoin(profiles, eq(profiles.userId, squadMembers.userId))
    .innerJoin(squads, eq(squads.id, squadMembers.squadId))
    .where(and(
      inArray(squadMembers.squadId, squadIds),
      isNull(profiles.suspendedAt),
      isNull(squads.suspendedAt),
    ));
  const personalRecipients = new Set(personalRecipientIds);
  const recipients = [...new Set(members.map((member) => member.userId))]
    .filter((userId) => !personalRecipients.has(userId));

  const claimed = await db.insert(events).values({
    id: resultsOutEventId(matchId),
    kind: RESULTS_OUT_EVENT,
    matchId,
    payload: { status: "sending", recipients: recipients.length },
  }).onConflictDoNothing().returning({ id: events.id });
  if (claimed.length === 0) return;

  const title = resultCard.score && resultCard.away
    ? `${resultCard.home.name} ${resultCard.score.home}-${resultCard.score.away} ${resultCard.away.name}`
    : "Results are in";
  const body = resultCard.mvp
    ? `${resultCard.mvp.name} is MVP with ${withRating(resultCard.mvp.score)}. See the match card.`
    : "See how it went.";
  const delivery = await sendMatchNotification(db, sender, recipients, { title, body, slug }, {
    matchId,
    mode: "playing",
  });
  await db.update(events).set({
    payload: { status: "complete", recipients: recipients.length, ...delivery },
  }).where(eq(events.id, resultsOutEventId(matchId)));
}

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
  let slug: string | undefined;
  let personalRecipientIds: string[] = [];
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
    personalRecipientIds = rows.map((row) => row.userId);
    slug = rows[0]?.slug ?? (await db.select({ slug: matches.slug })
      .from(matches).where(eq(matches.id, matchId)))[0]?.slug;
    const delivery = slug
      ? await sendMatchNotification(db, sender, personalRecipientIds, {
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

  if (slug) {
    try {
      await notifySquadsResultsOut(db, sender, matchId, slug, personalRecipientIds);
    } catch (error) {
      console.error("[push] Failed to deliver squad result notification", { matchId, error });
    }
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
