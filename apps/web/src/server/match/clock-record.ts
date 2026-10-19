import { and, desc, eq, inArray } from "drizzle-orm";
import { events } from "@campus-ball/db";
import { FULL_TIME_UNDO_MS, matchScheduledEnd } from "@campus-ball/shared/match-rules";
import type { DbLike } from "./repository";

/** Clock actions may race within one millisecond. Audit ordering must not depend on random UUID order. */
export function clockEventTime(previous: { createdAt: Date } | null, now: Date): Date {
  return new Date(Math.max(now.getTime(), previous ? previous.createdAt.getTime() + 1 : now.getTime()));
}

export async function latestClockEvent(db: DbLike, matchId: string): Promise<typeof events.$inferSelect | null> {
  const [event] = await db.select().from(events).where(and(eq(events.matchId, matchId),
    inArray(events.kind, ["match.ended", "match.full_time_undone"])))
    .orderBy(desc(events.createdAt), desc(events.id)).limit(1);
  return event ?? null;
}

export function manualFullTimeUndoUntil(match: { endedAt: Date | null; cancelledAt: Date | null;
  ratingsRevealedAt: Date | null; kickoffAt: Date; durationMin: number }, event: Awaited<ReturnType<typeof latestClockEvent>>): Date | null {
  if (!match.endedAt || match.cancelledAt || match.ratingsRevealedAt || event?.kind !== "match.ended" ||
      !event.userId || !event.payload || typeof event.payload !== "object" ||
      !("endedAt" in event.payload) || event.payload.endedAt !== match.endedAt.toISOString() ||
      ("automatic" in event.payload && event.payload.automatic === true)) return null;
  return new Date(Math.min(match.endedAt.getTime() + FULL_TIME_UNDO_MS,
    matchScheduledEnd(match.kickoffAt, match.durationMin).getTime()));
}
