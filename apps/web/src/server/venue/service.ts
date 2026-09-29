import { and, asc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { squadMembers, squads, venues, type Db } from "@campus-ball/db";
import type { CreateSquadVenueInput, Venue } from "@campus-ball/shared";
import { ApiError } from "../errors";
import { containsObjectionableName } from "../moderation/name-filter";

type VenueRow = typeof venues.$inferSelect;

export function toVenue(row: VenueRow, addedByName: string | null = null): Venue {
  return {
    id: row.id,
    name: row.name,
    area: row.area,
    lat: row.lat,
    lng: row.lng,
    checkinRadiusM: row.checkinRadiusM,
    squadId: row.squadId,
    addedByName,
    notes: row.notes,
    pitchCount: row.pitchCount,
  };
}

export async function listActiveVenues(db: Db, userId: string): Promise<Venue[]> {
  const memberships = await db.select({
    squadId: squadMembers.squadId,
    timezone: squads.timezone,
  })
    .from(squadMembers)
    .innerJoin(squads, eq(squads.id, squadMembers.squadId))
    .where(eq(squadMembers.userId, userId));
  const squadIds = memberships.map(row => row.squadId);
  const squadTimezones = [...new Set(memberships.map(row => row.timezone))];
  const recommended = squadIds.length === 0
    ? isNull(venues.squadId)
    : and(
      isNull(venues.squadId),
      or(isNull(venues.timezone), inArray(venues.timezone, squadTimezones)),
    );
  const visible = squadIds.length === 0
    ? recommended
    : or(recommended, inArray(venues.squadId, squadIds));
  const rows = await db
    .select()
    .from(venues)
    .where(and(eq(venues.isActive, true), visible))
    .orderBy(
      asc(sql<number>`case when ${venues.squadId} is null then 0 else 1 end`),
      asc(venues.name),
    );
  const ownedIds = [...new Set(rows.flatMap(row => row.squadId === null ? [] : [row.squadId]))];
  const squadRows = ownedIds.length === 0 ? [] : await db.select({ id: squads.id, name: squads.name })
    .from(squads)
    .where(inArray(squads.id, ownedIds));
  const names = new Map(squadRows.map(row => [row.id, row.name]));
  return rows.map(row => toVenue(row, row.squadId === null ? null : names.get(row.squadId) ?? null));
}

export function venueDistanceMetres(
  left: Pick<Venue, "lat" | "lng">,
  right: Pick<Venue, "lat" | "lng">,
): number {
  const radians = Math.PI / 180;
  const latDelta = (right.lat - left.lat) * radians;
  const lngDelta = (right.lng - left.lng) * radians;
  const value = Math.sin(latDelta / 2) ** 2 +
    Math.cos(left.lat * radians) * Math.cos(right.lat * radians) * Math.sin(lngDelta / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

export async function createSquadVenue(
  db: Db,
  args: { squadId: string; userId: string; input: CreateSquadVenueInput },
): Promise<Venue> {
  const [squad] = await db.select({
    id: squads.id,
    name: squads.name,
    createdBy: squads.createdBy,
    archivedAt: squads.archivedAt,
    suspendedAt: squads.suspendedAt,
  }).from(squads).where(eq(squads.id, args.squadId));
  if (!squad || squad.suspendedAt !== null) throw new ApiError("squad_not_found", "Squad not found");
  if (squad.archivedAt !== null) throw new ApiError("squad_archived", "This squad has been archived");

  const [membership] = await db.select({ role: squadMembers.role })
    .from(squadMembers)
    .where(and(eq(squadMembers.squadId, args.squadId), eq(squadMembers.userId, args.userId)));
  if (!membership) throw new ApiError("not_a_squad_member", "Join this squad before adding a pitch");
  if (squad.createdBy !== args.userId && membership.role !== "owner" && membership.role !== "manager") {
    throw new ApiError("forbidden", "Only squad owners and managers can add pitches");
  }

  const name = args.input.name.trim();
  if (containsObjectionableName(name)) {
    throw new ApiError("name_rejected", "Pitch name contains language that is not allowed");
  }
  const nearby = (await listActiveVenues(db, args.userId)).filter(candidate =>
    venueDistanceMetres(candidate, args.input) <= 150
  );
  if (nearby.length > 0 && args.input.confirmNearby !== true) {
    throw new ApiError("venue_nearby", "A nearby pitch already exists", { nearby });
  }

  const [created] = await db.insert(venues).values({
    name,
    area: squad.name,
    lat: args.input.lat,
    lng: args.input.lng,
    checkinRadiusM: 200,
    notes: args.input.notes?.trim() || null,
    pitchCount: args.input.pitchCount ?? null,
    squadId: squad.id,
    addedBy: args.userId,
  }).returning();
  if (!created) throw new Error("Venue insert returned no row");
  return toVenue(created, squad.name);
}
