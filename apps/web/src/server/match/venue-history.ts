import { asc, eq, and, inArray } from 'drizzle-orm';
import { events } from '@campus-ball/db';
import { venueChangeSchema, type VenueChange } from '@campus-ball/shared';
import type { DbLike } from './repository';

export async function loadVenueHistory(db: DbLike, matchId: string): Promise<VenueChange[]> {
  return (await loadVenueHistories(db, [matchId])).get(matchId) ?? [];
}

export async function loadVenueHistories(db: DbLike, matchIds: string[]): Promise<Map<string, VenueChange[]>> {
  const histories = new Map<string, VenueChange[]>();
  if (matchIds.length === 0) return histories;
  const rows = await db.select({ matchId: events.matchId, payload: events.payload, createdAt: events.createdAt }).from(events)
    .where(and(inArray(events.matchId, matchIds), eq(events.kind, 'match.venue_changed')))
    .orderBy(asc(events.createdAt), asc(events.id));
  for (const row of rows) {
    const parsed = venueChangeSchema.omit({ changedAt: true }).safeParse(row.payload);
    if (parsed.success && row.matchId) histories.set(row.matchId, [...(histories.get(row.matchId) ?? []),
      { ...parsed.data, changedAt: row.createdAt.toISOString() }]);
  }
  return histories;
}
