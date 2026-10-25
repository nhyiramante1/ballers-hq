import { and, eq, gte, inArray, isNotNull, isNull, or } from "drizzle-orm";
import {
  events,
  matchMvpAwards,
  matchPlayers,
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
import { playedRatingUserIds } from "../rating/participants";
import { hasMatchAttendance } from "../match/played";
import { loadRecruiting } from '../profile/recruiting';
import { loadLatenessAudits } from '../rating/lateness';
import { recruitingEventId } from '../referrals/reward-notice';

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
    ? resultCard.mvp.score === null
      ? `${resultCard.mvp.name} ${resultCard.mvp.name.includes(" & ") ? "share" : "is"} MVP. See the match card.`
      : `${resultCard.mvp.name} is MVP with ${withRating(resultCard.mvp.score)}. See the match card.`
    : "See how it went.";
  const delivery = await sendMatchNotification(db, sender, recipients, { title, body, slug }, {
    category: "results",
    matchId,
    mode: "playing",
  });
  await db.update(events).set({
    payload: { status: "complete", recipients: recipients.length, ...delivery },
  }).where(eq(events.id, resultsOutEventId(matchId)));
}

/**
 * Announces the reveal without ever putting scores or rater identities on a lock screen.
 *
 * `rating_history` is written in the reveal transaction immediately before this runs. Using
 * it as the recipient source keeps the notification's promise identical to the read surface:
 * fewer than `MIN_RATERS_TO_APPLY` gets a personal explanation instead of silence. Identities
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
    const [match] = await db.select({ cancelledAt: matches.cancelledAt, revealedAt: matches.ratingsRevealedAt })
      .from(matches).where(eq(matches.id, matchId));
    if (!match || match.cancelledAt || !match.revealedAt || !await hasMatchAttendance(db, matchId)) {
      return { eligiblePlayers: 0, configured, sent: 0, failed: 0, retired: 0 };
    }
    const rows = await db.select({
      userId: ratingHistory.userId,
      slug: matches.slug,
    }).from(ratingHistory)
      .innerJoin(matches, eq(matches.id, ratingHistory.matchId))
      .where(and(
        eq(ratingHistory.matchId, matchId),
        gte(ratingHistory.raterCount, MIN_RATERS_TO_APPLY),
      ));
    // #203: when the reveal materialized an MVP award, every attended account player can see it.
    const [award] = await db.select({ id: matchMvpAwards.id }).from(matchMvpAwards)
      .where(eq(matchMvpAwards.matchId, matchId))
      .limit(1);
    const mvpRows = award
      ? await db.select({ userId: matchPlayers.userId }).from(matchPlayers)
          .where(and(
            eq(matchPlayers.matchId, matchId),
            isNotNull(matchPlayers.userId),
            eq(matchPlayers.isVerified, true),
            or(isNotNull(matchPlayers.checkedInAt), eq(matchPlayers.attendance, "present")),
          ))
      : [];
    const ratingRecipients = new Set(rows.map((row) => row.userId));
    const mvpRecipients = new Set(mvpRows.flatMap((row) => row.userId ? [row.userId] : []));
    const insufficient = new Set((await playedRatingUserIds(db, matchId))
      .filter((id) => !ratingRecipients.has(id)));
    personalRecipientIds = [...new Set([...ratingRecipients, ...mvpRecipients, ...insufficient])];
    slug = rows[0]?.slug ?? (await db.select({ slug: matches.slug })
      .from(matches).where(eq(matches.id, matchId)))[0]?.slug;
    let delivery: PushDeliveryResult = { sent: 0, failed: 0, retired: 0 };
    const claim = await db.insert(events).values({ id: recruitingEventId('personal-reveal', matchId),
      kind: 'notification.ratings_revealed.claim', matchId, payload: { status: 'claimed' },
    }).onConflictDoNothing().returning({ id: events.id });
    const send = async (userIds: string[], title: string, body: string, url?: string) => {
      if (!claim.length || !slug || userIds.length === 0) return;
      const next = await sendMatchNotification(db, sender, userIds, { title, body, slug, ...(url ? { url } : {}) }, { category: "results", matchId });
      delivery = {
        sent: delivery.sent + next.sent,
        failed: delivery.failed + next.failed,
        retired: delivery.retired + next.retired,
      };
    };
    const [recruiting, audits] = claim.length ? await Promise.all([
      loadRecruiting(db, [...ratingRecipients]), loadLatenessAudits(db, matchId),
    ]) : [new Map(), new Map()];
    const recoverable = new Set<string>();
    for (const userId of ratingRecipients) {
      const reward = recruiting.get(userId), audit = audits.get(userId);
      if (!reward || !audit || audit.penalty <= 0 || reward.latenessLost <= reward.restored ||
        reward.restoredByMatch[matchId] === undefined || reward.restoredByMatch[matchId] >= audit.penalty) continue;
      recoverable.add(userId);
      await send([userId], `Lateness took ${Math.round(audit.penalty * 100) / 100} day-rating points`,
        `${mvpRecipients.has(userId) ? 'Your ratings and MVP are ready.' : 'Your ratings are ready.'} Invite a player with your code to win them back.`, '/recruiting');
    }
    await send(
      [...ratingRecipients].filter((userId) => mvpRecipients.has(userId) && !recoverable.has(userId)),
      "Your ratings and MVP are ready",
      "Your match ratings and MVP result are now available. Tap to see the match.",
    );
    await send(
      [...mvpRecipients].filter((userId) => !ratingRecipients.has(userId)),
      "Match MVP is ready",
      "Not enough teammates rated you this time. The match MVP result is now available.",
    );
    await send(
      [...ratingRecipients].filter((userId) => !mvpRecipients.has(userId) && !recoverable.has(userId)),
      "Your ratings are ready",
      "Your match ratings are now available. Tap to see your result.",
    );
    await send(
      [...insufficient].filter((userId) => !mvpRecipients.has(userId)),
      "Your match ratings",
      "Not enough teammates rated you this time",
    );
    result = { eligiblePlayers: personalRecipientIds.length, configured, ...delivery };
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
