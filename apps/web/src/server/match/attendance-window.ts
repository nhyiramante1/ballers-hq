import { and, desc, eq } from "drizzle-orm";
import { events } from "@campus-ball/db";
import { lineupClosesAt, matchScheduledEnd } from "@campus-ball/shared/match-rules";
import type { DbLike } from "./repository";

/** Preserve an already registered closing job only when it matches the current scheduled end. */
export async function attendanceClosesAt(db: DbLike, match: {
  id: string; kickoffAt: Date; durationMin: number; endedAt?: Date | null;
}): Promise<Date> {
  const rows = await db.select({ payload: events.payload }).from(events).where(and(
    eq(events.matchId, match.id), eq(events.kind, "qstash.scheduled"),
  )).orderBy(desc(events.createdAt), desc(events.id));
  const scheduled = rows.find(row => row.payload !== null && typeof row.payload === "object" &&
    "kind" in row.payload && row.payload.kind === "attendance_close")?.payload;
  const end = match.endedAt ?? matchScheduledEnd(match.kickoffAt, match.durationMin);
  if (scheduled !== null && typeof scheduled === "object" && "notBefore" in scheduled &&
      typeof scheduled.notBefore === "string" && Date.parse(scheduled.notBefore) === end.getTime()) {
    return end;
  }
  return lineupClosesAt(match.kickoffAt, match.durationMin, match.endedAt);
}
