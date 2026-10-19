import { events, matches, type Db } from "@campus-ball/db";
import { and, eq } from "drizzle-orm";
import { LINEUP_GRACE_MS, OPEN_MATCH_CAP_MIN, matchScheduledEnd } from "@campus-ball/shared/match-rules";

import { ApiError } from "../errors";
import { loadSquadMatchAuthority } from "./authority";
import { loadMatchForUpdate } from "./repository";
import { deriveStatus } from "./state";
import { qstashCallbackUrl, type QStashClient } from "../qstash/client";
import { scheduleResultCardWarm } from "./result-card-warm";

export type EndMatchOutcome = "ended" | "already_ended";
const RATING_WINDOW_MS = 24 * 60 * 60_000;

/**
 * Records the actual final whistle. The timestamp is durable rather than represented by
 * shortening the advertised duration, so history can distinguish a scheduled length from
 * what happened and every old row keeps the scheduled-end fallback.
 */
function scheduledAttendanceClose(payload: unknown): { messageId: string; notBefore: string } | null {
  if (!payload || typeof payload !== "object" || !("kind" in payload) ||
      payload.kind !== "attendance_close" || !("messageId" in payload) ||
      typeof payload.messageId !== "string" || !("notBefore" in payload) ||
      typeof payload.notBefore !== "string") return null;
  return { messageId: payload.messageId, notBefore: payload.notBefore };
}

async function rescheduleAttendanceClose(
  db: Db,
  client: QStashClient,
  matchId: string,
  endedAt: Date,
): Promise<void> {
  const closesAt = new Date(endedAt.getTime() + LINEUP_GRACE_MS);
  const rows = await db.select({ payload: events.payload }).from(events).where(and(
    eq(events.matchId, matchId), eq(events.kind, "qstash.scheduled"),
  ));
  const scheduled = rows.flatMap(row => {
    const value = scheduledAttendanceClose(row.payload);
    return value ? [value] : [];
  });
  if (scheduled.some(entry => Date.parse(entry.notBefore) === closesAt.getTime())) return;

  const ids = [...new Set(scheduled.map(entry => entry.messageId))];
  const outcomes = await Promise.allSettled(ids.map(messageId => client.cancel(messageId)));
  const cancellations = outcomes.map((outcome, index) => ({
    kind: outcome.status === "fulfilled" ? "qstash.cancelled" as const : "qstash.cancel_failed" as const,
    messageId: ids[index]!,
  }));
  if (cancellations.length > 0) {
    await db.insert(events).values(cancellations.map(result => ({
      kind: result.kind,
      matchId,
      payload: { messageId: result.messageId },
    })));
  }
  const scheduledFor = closesAt.toISOString();
  const messageId = await client.publish({
    destination: qstashCallbackUrl(),
    body: JSON.stringify({ matchId, kind: "attendance_close", scheduledFor }),
    notBefore: closesAt,
    deduplicationId: `${matchId}_attendance_close_full_time`,
  });
  await db.insert(events).values({
    kind: "qstash.scheduled",
    matchId,
    payload: { kind: "attendance_close", messageId, notBefore: scheduledFor, source: "full_time" },
  });
}

export async function endMatch(db: Db, client: QStashClient | null, args: {
  matchId: string;
  actorId: string;
  /** Test-only clock. Production samples after the row lock is held. */
  now?: Date;
  /** Server-only signed cap job. Never populated from match API input. */
  automatic?: boolean;
}): Promise<EndMatchOutcome> {
  const result = await db.transaction(async (tx) => {
    const loaded = await loadMatchForUpdate(tx, args.matchId);
    const match = loaded.match;
    if (!match) throw new Error("Locked match row is unavailable");
    const now = args.now ?? new Date();
    const authority = await loadSquadMatchAuthority(tx, match, args.actorId, now);
    if (!args.automatic && !authority.canManageMatch) {
      throw new ApiError("forbidden", "Only the caller or a squad owner or manager can end this match");
    }

    // A retry after a slow response is success, but it cannot move the final whistle.
    if (match.endedAt !== null) return { outcome: "already_ended" as const, endedAt: match.endedAt };
    if (now < match.kickoffAt) {
      throw new ApiError("rsvp_closed", "A match cannot end before kickoff");
    }
    const status = deriveStatus(loaded.facts, loaded.players, loaded.roles, now);
    const cap = matchScheduledEnd(match.kickoffAt, OPEN_MATCH_CAP_MIN);
    if (args.automatic && (match.durationMin !== OPEN_MATCH_CAP_MIN || now < cap ||
        match.cancelledAt !== null || loaded.facts.publishedAt === null || loaded.facts.ratingsRevealedAt !== null)) {
      throw new ApiError("rsvp_closed", "Automatic close is not due for this match");
    }
    if (status !== "live" && !(args.automatic && status === "completed")) {
      throw new ApiError("rsvp_closed", "This match has already ended");
    }

    const endedAt = args.automatic ? cap : now;
    const ratingsRevealAt = new Date(endedAt.getTime() + RATING_WINDOW_MS);
    await tx.update(matches).set({
      endedAt,
      ratingsRevealAt,
      status: "completed",
      updatedAt: now,
    }).where(eq(matches.id, args.matchId));
    await tx.insert(events).values({
      kind: "match.ended",
      matchId: args.matchId,
      userId: args.automatic ? null : args.actorId,
      createdAt: now,
      payload: { endedAt: endedAt.toISOString(), ratingsRevealAt: ratingsRevealAt.toISOString(), ...(args.automatic ? { automatic: true } : {}) },
    });
    return { outcome: "ended" as const, endedAt };
  });
  if (result.outcome === "ended") scheduleResultCardWarm(db, args.matchId);
  if (client) await rescheduleAttendanceClose(db, client, args.matchId, result.endedAt);
  return result.outcome;
}
