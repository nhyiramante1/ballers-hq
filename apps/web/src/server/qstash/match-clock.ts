import { and, eq, inArray } from "drizzle-orm";
import { events, type Db } from "@campus-ball/db";
import { LINEUP_GRACE_MS, OPEN_MATCH_CAP_MIN, matchScheduledEnd } from "@campus-ball/shared/match-rules";
import { loadMatchForUpdate } from "../match/repository";
import { attendanceClosesAt } from "../match/attendance-window";
import { ratingFollowupAt } from "../rating/followup-policy";
import { latestClockEvent } from "../match/clock-record";
import { qstashCallbackUrl, qstashRatingRevealUrl, qstashRatingReminderUrl, qstashRatingFollowupUrl, reminderTimes, type QStashClient } from "./client";

type Job = { kind: string; at: Date; destination: string; eventKind: string };
type Registered = { kind: string; messageId: string; notBefore: string };
function registered(payload: unknown, eventKind: string): Registered | null {
  if (!payload || typeof payload !== "object") return null;
  const entry = payload as Partial<Registered>;
  if (typeof entry.messageId !== "string" || typeof entry.notBefore !== "string") return null;
  const kind = eventKind === "qstash.rating_reveal.scheduled" ? "ratings_reveal"
    : eventKind === "qstash.rating_followup.scheduled" ? "rating_followup"
    : eventKind === "qstash.rating_reminder.scheduled" ? "rating_reminder" : entry.kind;
  return typeof kind === "string" ? { kind, messageId: entry.messageId, notBefore: entry.notBefore } : null;
}

/** Serializes scheduling with clock writes. Publish replacements before cancelling old jobs.
 * A failed attempt leaves its generation's deduplicated publications live, so a retry can
 * recover even if QStash accepted a publish whose response or DB commit was lost. */
export async function syncMatchClockJobs(db: Db, client: QStashClient, args: {
  matchId: string; clockEventId: string; now?: Date; ratingWindowOnly?: boolean;
}) {
  return db.transaction(async tx => {
    const loaded = await loadMatchForUpdate(tx, args.matchId);
    const match = loaded.match!;
    if (match.cancelledAt || match.ratingsRevealedAt) return false;
    if (args.ratingWindowOnly) {
      const [attempt] = await tx.select().from(events).where(and(eq(events.id, args.clockEventId),
        eq(events.matchId, match.id), eq(events.kind, 'rating.window.changed')));
      if (!attempt?.payload || typeof attempt.payload !== 'object' || !('newAt' in attempt.payload) ||
        attempt.payload.newAt !== match.ratingsRevealAt?.toISOString()) return false;
    } else {
      const current = await latestClockEvent(tx, match.id);
      if (current?.id !== args.clockEventId) return false;
    }
    const now = args.now ?? new Date();
    const scheduledEnd = matchScheduledEnd(match.kickoffAt, match.durationMin);
    const end = match.endedAt ?? scheduledEnd;
    const reveal = match.ratingsRevealAt;
    const jobs: Job[] = [
      { kind: "attendance_close", at: new Date(end.getTime() + LINEUP_GRACE_MS), destination: qstashCallbackUrl(), eventKind: "qstash.scheduled" },
      ...(reveal ? [
        { kind: "ratings_reveal", at: reveal, destination: qstashRatingRevealUrl(), eventKind: "qstash.rating_reveal.scheduled" },
        { kind: "rating_reminder", at: new Date(reveal.getTime() - 4 * 60 * 60_000), destination: qstashRatingReminderUrl(), eventKind: "qstash.rating_reminder.scheduled" },
      ] : []),
    ];
    // Window-only edits preserve legacy attendance-close jobs; a full clock sync replaces them.
    const close = args.ratingWindowOnly ? await attendanceClosesAt(tx, match) : new Date(end.getTime() + LINEUP_GRACE_MS);
    const followup = reveal ? ratingFollowupAt(close, reveal) : null;
    if (followup && followup > now) jobs.push({ kind: "rating_followup", at: followup,
      destination: qstashRatingFollowupUrl(), eventKind: "qstash.rating_followup.scheduled" });
    // The safety job is retained even while manually ended. If undo or a network retry
    // fails part-way, it remains the recovery path and cannot be lost to cancellation.
    if (match.durationMin === OPEN_MATCH_CAP_MIN) {
      for (const [kind, at] of [
        ["full_time_nudge", new Date(scheduledEnd.getTime() - 15 * 60_000)],
        ["automatic_full_time", scheduledEnd],
      ] as const) {
        if (at > now) jobs.push({ kind, at, destination: new URL("full-time", qstashCallbackUrl()).toString(), eventKind: "qstash.scheduled" });
      }
    }
    const checkin = reminderTimes(match.kickoffAt, match.durationMin).checkin_nudge;
    if (!match.endedAt && checkin > now) jobs.push({ kind: "checkin_nudge", at: checkin, destination: qstashCallbackUrl(), eventKind: "qstash.scheduled" });
    const rows = await tx.select().from(events).where(and(eq(events.matchId, match.id), inArray(events.kind,
      ["qstash.scheduled", "qstash.rating_reveal.scheduled", "qstash.rating_reminder.scheduled", "qstash.rating_followup.scheduled", "qstash.cancelled"])));
    const cancelled = new Set(rows.filter(row => row.kind === "qstash.cancelled").flatMap(row =>
      row.payload && typeof row.payload === "object" && "messageId" in row.payload && typeof row.payload.messageId === "string" ? [row.payload.messageId] : []));
    const clockKinds = new Set(["attendance_close", "ratings_reveal", "rating_reminder", "rating_followup", "checkin_nudge", "full_time_nudge", "automatic_full_time"]);
    const active = rows.flatMap(row => {
      const job = registered(row.payload, row.kind);
      return job && !cancelled.has(job.messageId) && clockKinds.has(job.kind) ? [job] : [];
    });
    const keep = new Set<string>();
    for (const job of jobs.filter(job => !args.ratingWindowOnly ||
      job.kind === 'ratings_reveal' || ((job.kind === 'rating_reminder' || job.kind === 'rating_followup') && job.at > now))) {
      const notBefore = job.at.toISOString();
      const existing = active.filter(entry => entry.kind === job.kind && Date.parse(entry.notBefore) === job.at.getTime());
      if (existing.length) { existing.forEach(entry => keep.add(entry.messageId)); continue; }
      const messageId = await client.publish({ destination: job.destination,
        body: JSON.stringify({ matchId: match.id, ...(job.eventKind === "qstash.scheduled" ? { kind: job.kind, scheduledFor: notBefore } : {}) }),
        ...(args.ratingWindowOnly && job.kind === 'ratings_reveal' && job.at <= now ? { immediate: true } : {}),
        notBefore: job.at, deduplicationId: `${match.id}_${job.kind}_clock_${args.clockEventId.replaceAll("-", "")}` });
      keep.add(messageId);
      await tx.insert(events).values({ kind: job.eventKind, matchId: match.id,
        payload: { kind: job.kind, messageId, notBefore, clockEventId: args.clockEventId,
          ...(args.ratingWindowOnly && job.kind === 'ratings_reveal' && job.at <= now ? { immediate: true } : {}) } });
    }
    for (const messageId of new Set(active.filter(job => !keep.has(job.messageId) &&
      (!args.ratingWindowOnly || job.kind === "rating_followup")).map(job => job.messageId))) {
      try {
        await client.cancel(messageId);
        await tx.insert(events).values({ kind: "qstash.cancelled", matchId: match.id, payload: { messageId } });
      } catch {
        await tx.insert(events).values({ kind: "qstash.cancel_failed", matchId: match.id, payload: { messageId } });
      }
    }
    return true;
  });
}
