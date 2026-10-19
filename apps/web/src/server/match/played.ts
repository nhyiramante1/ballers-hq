import { and, eq, inArray, isNotNull, or } from "drizzle-orm";
import { matchPlayers } from "@campus-ball/db";
import type { DbLike } from "./repository";

/** Guests and host-added players count too. Account/rating eligibility is a different question. */
export async function hasMatchAttendance(db: DbLike, matchId: string): Promise<boolean> {
  const rows = await db.select({ id: matchPlayers.id }).from(matchPlayers).where(and(
    eq(matchPlayers.matchId, matchId),
    or(isNotNull(matchPlayers.checkedInAt), inArray(matchPlayers.attendance, ["present", "late"])),
  )).limit(1);
  return rows.length > 0;
}
