import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { events, matches, squads, venues, type Db } from "@campus-ball/db";
import { matchTitle } from "@campus-ball/shared/match-title";
import { attendanceWasClosed, playedRatingUserIds, ratingMembers, submittedRatingUserIds } from "../rating/participants";
import { attendanceClosesAt } from "../match/attendance-window";
import { ratingFollowupIsDue } from "../rating/followup-policy";
import type { ApnsSender } from "./apns";
import { eligibleNotificationUserIds, sendAppNotification } from "./transactional";

export type RatingPromptKind = "rate_now" | "rate_reminder" | "rate_followup";

export function ratingPromptId(matchId: string, userId: string, kind: RatingPromptKind): string {
  const hex = createHash("sha256").update(`rating-prompt:${kind}:${matchId}:${userId}`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export function ratingPromptCopy(kind: RatingPromptKind, title: string, revealAt: Date, timezone: string) {
  if (kind === "rate_followup") return { title: "Still time to rate",
    body: `Rate the players from ${title} before ratings reveal at ${new Intl.DateTimeFormat("en", {
      hour: "numeric", minute: "2-digit", timeZone: timezone,
    }).format(revealAt)}.` };
  return kind === "rate_now"
    ? { title: "Rate players", body: `Rate the players from ${title}` }
    : { title: "Your teammates are waiting", body: `Ratings reveal at ${new Intl.DateTimeFormat("en", {
      hour: "numeric", minute: "2-digit", timeZone: timezone,
    }).format(revealAt)}. Your teammates are waiting on yours.` };
}

/** Durable per-player claims cover retries, not merely per-device sends. Browser transport is separate. */
export async function notifyRatingPrompt(
  db: Db, sender: ApnsSender | null, matchId: string, kind: RatingPromptKind, now?: Date,
): Promise<{ claimed: number }> {
  const claimed = await db.transaction(async (tx) => {
    const [match] = await tx.select().from(matches).where(eq(matches.id, matchId)).for("update");
    if (!match || match.cancelledAt || match.ratingsRevealedAt || !match.ratingsRevealAt ||
        (now ?? new Date()) >= match.ratingsRevealAt || !await attendanceWasClosed(tx, matchId)) return [];
    if (kind === "rate_reminder" && (now ?? new Date()).getTime() < match.ratingsRevealAt.getTime() - 4 * 60 * 60_000) return [];
    if (kind === "rate_followup" && (match.status === "cancelled" ||
        !ratingFollowupIsDue(await attendanceClosesAt(tx, match), match.ratingsRevealAt, now ?? new Date()))) return [];
    const submitted = await submittedRatingUserIds(tx, matchId);
    const activeMembers = new Set((await ratingMembers(tx, matchId)).map(member => member.userId));
    const audience = await eligibleNotificationUserIds(tx,
      (await playedRatingUserIds(tx, matchId)).filter((id) => activeMembers.has(id) && !submitted.has(id)), "results");
    const [squad] = await tx.select({ name: squads.name, timezone: squads.timezone, suspendedAt: squads.suspendedAt }).from(squads)
      .where(eq(squads.id, match.squadId));
    const [away] = match.awaySquadId ? await tx.select({ name: squads.name, suspendedAt: squads.suspendedAt })
      .from(squads).where(eq(squads.id, match.awaySquadId)) : [];
    const [venue] = await tx.select({ name: venues.name }).from(venues).where(eq(venues.id, match.venueId));
    if (!squad || squad.suspendedAt || away?.suspendedAt || !venue) return [];
    const title = matchTitle({ title: match.title, squad,
      awaySquad: away ?? null, venue, opponentName: match.opponentName });
    const copy = ratingPromptCopy(kind, title, match.ratingsRevealAt, squad.timezone);
    const rows: Array<{ id: string; userId: string; slug: string; title: string; timezone: string; copy: typeof copy }> = [];
    for (const userId of audience) {
      const id = ratingPromptId(matchId, userId, kind);
      const inserted = await tx.insert(events).values({ id, matchId, userId,
        kind: `notification.${kind}.delivery`, payload: { status: "claimed" },
      }).onConflictDoNothing().returning({ id: events.id });
      if (inserted.length) rows.push({ id, userId, slug: match.slug, title, timezone: squad.timezone, copy });
    }
    return rows;
  });
  for (const row of claimed) {
    // Personal participation, not the account's current organising mode. Do not queue an expiring
    // reminder for a later mode switch (which could happen after reveal and lose its rate URL).
    const [current] = await db.select({ revealedAt: matches.ratingsRevealedAt,
      revealAt: matches.ratingsRevealAt, cancelledAt: matches.cancelledAt, status: matches.status,
      id: matches.id, kickoffAt: matches.kickoffAt, durationMin: matches.durationMin, endedAt: matches.endedAt }).from(matches)
      .where(eq(matches.id, matchId));
    if (!current || current.revealedAt || current.cancelledAt || !current.revealAt ||
        (now ?? new Date()) >= current.revealAt ||
        (kind === "rate_followup" && (current.status === "cancelled" ||
          !ratingFollowupIsDue(await attendanceClosesAt(db, current), current.revealAt, now ?? new Date()))) ||
        (await submittedRatingUserIds(db, matchId)).has(row.userId)) {
      await db.update(events).set({ payload: { status: "skipped", reason: "window_or_submission_changed" } }).where(eq(events.id, row.id));
      continue;
    }
    const delivery = await sendAppNotification(db, sender, [row.userId], {
      ...(kind === "rate_followup" ? ratingPromptCopy(kind, row.title, current.revealAt, row.timezone) : row.copy), slug: row.slug, url: `/rate/${matchId}`, mode: "playing",
    }, { category: "results" });
    await db.update(events).set({ payload: { status: "complete", configured: sender !== null, ...delivery } })
      .where(and(eq(events.id, row.id), eq(events.matchId, matchId)));
  }
  return { claimed: claimed.length };
}
