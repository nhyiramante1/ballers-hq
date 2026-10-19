import { and, desc, eq } from "drizzle-orm";
import { events } from "@campus-ball/db";
import type { DbLike } from "./repository";

export { NOT_PLAYED_UNDO_MS } from "@campus-ball/shared/history-visibility";

/** Ordinary cancellations cannot be undone here: the timestamp must match our durable snapshot. */
export async function notPlayedState(db: DbLike, match: { id: string; cancelledAt: Date | null }) {
  if (!match.cancelledAt) return null;
  const rows = await db.select({ payload: events.payload, createdAt: events.createdAt }).from(events)
    .where(and(eq(events.matchId, match.id), eq(events.kind, "match.not_played")))
    .orderBy(desc(events.createdAt));
  return rows.find(row => row.createdAt.getTime() === match.cancelledAt!.getTime()) ?? null;
}
