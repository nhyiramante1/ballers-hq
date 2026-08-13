import { asc, eq } from "drizzle-orm";
import { venues, type Db } from "@campus-ball/db";
import type { Venue } from "@campus-ball/shared";

type VenueRow = typeof venues.$inferSelect;

export function toVenue(row: VenueRow): Venue {
  return {
    id: row.id,
    name: row.name,
    area: row.area,
    lat: row.lat,
    lng: row.lng,
    checkinRadiusM: row.checkinRadiusM,
  };
}

export async function listActiveVenues(db: Db): Promise<Venue[]> {
  const rows = await db
    .select()
    .from(venues)
    .where(eq(venues.isActive, true))
    .orderBy(asc(venues.name));
  return rows.map(toVenue);
}
