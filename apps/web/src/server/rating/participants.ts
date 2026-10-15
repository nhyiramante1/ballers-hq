import { and, eq, inArray, isNull } from "drizzle-orm";
import { accounts, events, matchPlayers, profiles, ratings } from "@campus-ball/db";
import type { DbLike } from "../match/repository";

/** Explicit adjudicated attendance, active profile, and a real sign-in account; never guests. */
export async function playedRatingUserIds(db: DbLike, matchId: string): Promise<string[]> {
  const rows = await db.select({ userId: profiles.userId }).from(matchPlayers)
    .innerJoin(profiles, eq(profiles.userId, matchPlayers.userId))
    .innerJoin(accounts, eq(accounts.userId, profiles.userId))
    .where(and(eq(matchPlayers.matchId, matchId),
      inArray(matchPlayers.attendance, ["present", "late"]), isNull(profiles.suspendedAt)));
  return [...new Set(rows.map((row) => row.userId))];
}

export async function submittedRatingUserIds(db: DbLike, matchId: string): Promise<Set<string>> {
  const rows = await db.select({ userId: ratings.raterId }).from(ratings)
    .where(eq(ratings.matchId, matchId));
  return new Set(rows.map((row) => row.userId));
}

export async function attendanceWasClosed(db: DbLike, matchId: string): Promise<boolean> {
  const rows = await db.select({ id: events.id }).from(events).where(and(
    eq(events.matchId, matchId), eq(events.kind, "attendance.close.adjudicated"),
  )).limit(1);
  return rows.length > 0;
}

export function everyoneSubmitted(played: readonly string[], submitted: ReadonlySet<string>): boolean {
  return played.length > 0 && played.every((userId) => submitted.has(userId));
}
