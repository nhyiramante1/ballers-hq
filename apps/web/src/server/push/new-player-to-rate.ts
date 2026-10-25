import { createHash } from "node:crypto";
import { and, eq, inArray, isNotNull, or } from "drizzle-orm";
import { events, matches, profiles, ratings, squads, userBlocks, users, venues, type Db } from "@campus-ball/db";
import { matchTitle } from "@campus-ball/shared/match-title";
import { footballDisplayName } from "@campus-ball/shared/player-name";
import { showAsRatingCandidateToViewer } from "@campus-ball/shared/rating";
import { ratingMembers, submittedRatingUserIds } from "../rating/participants";
import type { ApnsSender } from "./apns";
import { eligibleNotificationUserIds, sendAppNotification } from "./transactional";

/**
 * **#368 — "New player to rate". Owner, Sat 2026-10-24.**
 *
 * Both rating prompts (`rate_now` at attendance close, `rate_reminder` four hours before reveal) go
 * only to players who have not rated anyone. So when a player is added after people have rated —
 * Carmel, added to the 10-24 Mandem FC game after full time — everyone who already rated never
 * hears there is someone new, and the late player can reach the reveal with few or no ratings.
 *
 * Sent after the add commits, to players who have **already submitted a rating** in this match,
 * **may be offered the new player** (the rating screen's own rule, `showAsRatingCandidateToViewer`),
 * **have not rated them yet**, and have **no block either way** with them — a push naming a blocked
 * person would undo the block, the same reason the squad-join notice drops blocked pairs. Players
 * who have not rated at all are left to the existing prompts. Once per recipient per new player,
 * and only while the rating window is open.
 */
export function newPlayerToRateId(matchId: string, rateeUserId: string, userId: string): string {
  const hex = createHash("sha256").update(`new-player-to-rate:${matchId}:${rateeUserId}:${userId}`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export function newPlayerToRateCopy(name: string, title: string, revealAt: Date, timezone: string) {
  const at = new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit", timeZone: timezone }).format(revealAt);
  return { title: "New player to rate", body: `${name} was added to ${title}. Add your rating before ratings reveal at ${at}.` };
}

/** A durable claim is not permission to name a person after their audience changes. */
async function stillOffered(db: Db, match: typeof matches.$inferSelect, rateeUserId: string, userId: string) {
  const members = await ratingMembers(db, match.id);
  const [profile] = await db.select({ allowCrossSquadRatings: profiles.allowCrossSquadRatings })
    .from(profiles).where(eq(profiles.userId, rateeUserId));
  const [blocked] = await db.select({ id: userBlocks.id }).from(userBlocks).where(or(
    and(eq(userBlocks.blockerId, userId), eq(userBlocks.blockedUserId, rateeUserId)),
    and(eq(userBlocks.blockerId, rateeUserId), eq(userBlocks.blockedUserId, userId)),
  )).limit(1);
  const [suspended] = await db.select({ id: squads.id }).from(squads).where(and(
    inArray(squads.id, [match.squadId, ...(match.awaySquadId ? [match.awaySquadId] : [])]),
    isNotNull(squads.suspendedAt),
  )).limit(1);
  return !blocked && !suspended && profile !== undefined && showAsRatingCandidateToViewer(
    members.find(member => member.userId === userId), members.find(member => member.userId === rateeUserId), {
      windowOpen: true, blocked: false, homeSquadId: match.squadId,
      awaySquadId: match.awaySquadAcceptedAt && !match.awaySquadDeclinedAt ? match.awaySquadId : null,
      rateeAllowsCrossSquadRatings: profile.allowCrossSquadRatings,
    },
  );
}

export async function notifyNewPlayerToRate(
  db: Db, sender: ApnsSender | null, matchId: string, rateeUserId: string, now?: Date,
): Promise<{ claimed: number }> {
  const claimed = await db.transaction(async (tx) => {
    const [match] = await tx.select().from(matches).where(eq(matches.id, matchId)).for("update");
    if (!match || match.cancelledAt || match.ratingsRevealedAt || !match.ratingsRevealAt || (now ?? new Date()) >= match.ratingsRevealAt) return [];
    const members = await ratingMembers(tx, matchId);
    const ratee = members.find(member => member.userId === rateeUserId);
    if (!ratee) return [];
    const submitted = await submittedRatingUserIds(tx, matchId);
    const alreadyRated = new Set((await tx.select({ raterId: ratings.raterId }).from(ratings)
      .where(and(eq(ratings.matchId, matchId), eq(ratings.rateeId, rateeUserId)))).map(row => row.raterId));
    const blocked = new Set((await tx.select({ blockerId: userBlocks.blockerId, blockedUserId: userBlocks.blockedUserId }).from(userBlocks)
      .where(or(eq(userBlocks.blockerId, rateeUserId), eq(userBlocks.blockedUserId, rateeUserId))))
      .map(row => row.blockerId === rateeUserId ? row.blockedUserId : row.blockerId));
    const [rateeProfile] = await tx.select({ displayName: profiles.displayName, nickname: profiles.nickname,
      allowCrossSquadRatings: profiles.allowCrossSquadRatings, userName: users.name })
      .from(profiles).innerJoin(users, eq(users.id, profiles.userId)).where(eq(profiles.userId, rateeUserId));
    if (!rateeProfile) return [];
    const context = {
      windowOpen: true,
      blocked: false,
      homeSquadId: match.squadId,
      awaySquadId: match.awaySquadAcceptedAt && !match.awaySquadDeclinedAt ? match.awaySquadId : null,
      rateeAllowsCrossSquadRatings: rateeProfile.allowCrossSquadRatings ?? false,
    };
    // Participant eligibility and never rating yourself belong to the shared rule, not a second copy here.
    const candidates = members.flatMap(rater => rater.userId !== null &&
      submitted.has(rater.userId) && !alreadyRated.has(rater.userId) &&
      !blocked.has(rater.userId) && showAsRatingCandidateToViewer(rater, ratee, context) ? [rater.userId] : []);
    const audience = await eligibleNotificationUserIds(tx, candidates, "results");
    if (audience.length === 0) return [];
    const [squad] = await tx.select({ name: squads.name, timezone: squads.timezone, suspendedAt: squads.suspendedAt }).from(squads)
      .where(eq(squads.id, match.squadId));
    const [away] = match.awaySquadId ? await tx.select({ name: squads.name, suspendedAt: squads.suspendedAt })
      .from(squads).where(eq(squads.id, match.awaySquadId)) : [];
    const [venue] = await tx.select({ name: venues.name }).from(venues).where(eq(venues.id, match.venueId));
    if (!squad || squad.suspendedAt || away?.suspendedAt || !venue) return [];
    const name = footballDisplayName({ displayName: rateeProfile.displayName ?? rateeProfile.userName ?? "A player", nickname: rateeProfile.nickname });
    const copy = newPlayerToRateCopy(name, matchTitle({ title: match.title, squad, awaySquad: away ?? null, venue, opponentName: match.opponentName }),
      match.ratingsRevealAt, squad.timezone);
    const rows: Array<{ id: string; userId: string; slug: string }> = [];
    for (const userId of audience) {
      const id = newPlayerToRateId(matchId, rateeUserId, userId);
      const inserted = await tx.insert(events).values({ id, matchId, userId,
        kind: "notification.new_player_to_rate.delivery", payload: { status: "claimed", rateeUserId },
      }).onConflictDoNothing().returning({ id: events.id });
      if (inserted.length) rows.push({ id, userId, slug: match.slug });
    }
    return rows.map(row => ({ ...row, copy }));
  });
  for (const row of claimed) {
    // Re-read after commit: the window may have closed, or they may have rated the new player meanwhile.
    const [current] = await db.select().from(matches).where(eq(matches.id, matchId));
    const [rated] = await db.select({ id: ratings.id }).from(ratings)
      .where(and(eq(ratings.matchId, matchId), eq(ratings.raterId, row.userId), eq(ratings.rateeId, rateeUserId)));
    if (!current || current.ratingsRevealedAt || current.cancelledAt || !current.ratingsRevealAt || rated) {
      await db.update(events).set({ payload: { status: "skipped", rateeUserId, reason: "window_or_rating_changed" } }).where(eq(events.id, row.id));
      continue;
    }
    const offered = await stillOffered(db, current, rateeUserId, row.userId);
    // Refresh time after the eligibility reads as well as after any previous recipient's send.
    if (!offered || (now ?? new Date()) >= current.ratingsRevealAt) {
      await db.update(events).set({ payload: { status: "skipped", rateeUserId, reason: "window_or_audience_changed" } }).where(eq(events.id, row.id));
      continue;
    }
    const delivery = await sendAppNotification(db, sender, [row.userId], {
      ...row.copy, slug: row.slug, url: `/rate/${matchId}`, mode: "playing",
    }, { category: "results" });
    await db.update(events).set({ payload: { status: "complete", rateeUserId, configured: sender !== null, ...delivery } })
      .where(and(eq(events.id, row.id), eq(events.matchId, matchId)));
  }
  return { claimed: claimed.length };
}
