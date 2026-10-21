import { profiles, type Db } from '@campus-ball/db';
import { eq, inArray, sql } from 'drizzle-orm';

/** JSON lookup is valid before and after the additive column migration. No failed SQL/logs. */
export function dayRatingVisible() {
  return sql<boolean>`coalesce((to_jsonb(${profiles})->>'show_day_rating')::boolean, true)`;
}

export async function dayRatingPreferences(db: Pick<Db, 'select'>, userIds: readonly string[]): Promise<Map<string, boolean>> {
  if (userIds.length === 0) return new Map();
  const rows = await db.select({ userId: profiles.userId, show: dayRatingVisible() }).from(profiles)
    .where(inArray(profiles.userId, [...userIds]));
  return new Map(rows.map(row => [row.userId, row.show]));
}

export async function hasDayRatingColumn(db: Pick<Db, 'select'>, userId: string): Promise<boolean> {
  const [row] = await db.select({ present: sql<boolean>`to_jsonb(${profiles}) ? 'show_day_rating'` })
    .from(profiles).where(eq(profiles.userId, userId));
  return row?.present === true;
}
