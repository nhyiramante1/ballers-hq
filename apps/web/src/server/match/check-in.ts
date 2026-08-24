import { and, eq } from "drizzle-orm";
import { matchPlayers, matches, venues } from "@campus-ball/db";
import type { Db } from "@campus-ball/db";
import type { Attendance, CheckInInput, Rsvp } from "@campus-ball/shared";
import { env } from "@/lib/env";
import { ApiError } from "../errors";
import { loadMatchForUpdate, recordEvent } from "./repository";
import { countsAsConfirmed } from "./state";

const EARTH_RADIUS_M = 6_371_000;
const CHECKIN_LEAD_MS = 30 * 60_000;

export type CheckInDecision = {
  attendance: Extract<Attendance, "present" | "late">;
  distanceM: number;
  /** True means distance was measured and recorded but not used as an admission check. */
  verificationSkipped: boolean;
};

export function distanceMetres(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
): number {
  const radians = Math.PI / 180;
  const latDelta = (to.lat - from.lat) * radians;
  const lngDelta = (to.lng - from.lng) * radians;
  const value =
    Math.sin(latDelta / 2) ** 2 +
    Math.cos(from.lat * radians) *
      Math.cos(to.lat * radians) *
      Math.sin(lngDelta / 2) ** 2;
  return EARTH_RADIUS_M * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

export function decideCheckIn(args: {
  now: Date;
  kickoffAt: Date;
  durationMin: number;
  submitted: CheckInInput;
  venue: { lat: number; lng: number; checkinRadiusM: number };
  bypassGeofence?: boolean;
}): CheckInDecision {
  const opensAt = new Date(args.kickoffAt.getTime() - CHECKIN_LEAD_MS);
  const closesAt = new Date(args.kickoffAt.getTime() + args.durationMin * 60_000);
  if (args.now < opensAt || args.now >= closesAt) {
    throw new ApiError("outside_checkin_window", "Check-in is not open");
  }

  const distanceM = distanceMetres(args.submitted, args.venue);
  if (!args.bypassGeofence) {
    if (
      args.submitted.accuracyM === null ||
      args.submitted.accuracyM > args.venue.checkinRadiusM
    ) {
      throw new ApiError(
        "checkin_location_inaccurate",
        "Your location is not precise enough to verify check-in",
      );
    }
    if (distanceM > args.venue.checkinRadiusM) {
      throw new ApiError("outside_checkin_radius", "You are too far from this venue");
    }
  }

  return {
    attendance: args.now <= args.kickoffAt ? "present" : "late",
    distanceM,
    verificationSkipped: args.bypassGeofence === true,
  };
}

function canCheckIn(rsvp: Rsvp, isVerified: boolean): boolean {
  return countsAsConfirmed({ rsvp, isVerified });
}

export async function checkIn(
  db: Db,
  args: {
    matchId: string;
    userId: string;
    input: CheckInInput;
    now?: Date;
  },
): Promise<CheckInDecision> {
  const now = args.now ?? new Date();

  return db.transaction(async (tx) => {
    const loaded = await loadMatchForUpdate(tx, args.matchId);
    if (loaded.facts.cancelledAt) {
      throw new ApiError("match_cancelled", "This match was cancelled");
    }
    if (!loaded.facts.publishedAt) {
      throw new ApiError("forbidden", "A draft match cannot accept check-ins");
    }

    const [player] = await tx
      .select({
        id: matchPlayers.id,
        rsvp: matchPlayers.rsvp,
        isVerified: matchPlayers.isVerified,
        checkedInAt: matchPlayers.checkedInAt,
      })
      .from(matchPlayers)
      .where(
        and(
          eq(matchPlayers.matchId, args.matchId),
          eq(matchPlayers.userId, args.userId),
        ),
      );
    if (!player || !canCheckIn(player.rsvp, player.isVerified)) {
      throw new ApiError("forbidden", "A verified RSVP is required to check in");
    }
    if (player.checkedInAt) {
      throw new ApiError("already_checked_in", "You are already checked in");
    }

    const [venue] = await tx
      .select({
        lat: venues.lat,
        lng: venues.lng,
        checkinRadiusM: venues.checkinRadiusM,
      })
      .from(matches)
      .innerJoin(venues, eq(venues.id, matches.venueId))
      .where(eq(matches.id, args.matchId));
    if (!venue) throw new ApiError("not_found", "Match venue not found");

    const decision = decideCheckIn({
      now,
      kickoffAt: loaded.facts.kickoffAt,
      durationMin: loaded.facts.durationMin,
      submitted: args.input,
      venue,
      bypassGeofence: env.checkInGeofenceBypass,
    });

    await tx
      .update(matchPlayers)
      .set({
        checkedInAt: now,
        attendance: decision.attendance,
        updatedAt: now,
      })
      .where(eq(matchPlayers.id, player.id));
    await recordEvent(tx, {
      kind: `attendance.${decision.attendance}`,
      matchId: args.matchId,
      userId: args.userId,
      payload: {
        distanceM: Math.round(decision.distanceM),
        accuracyM: args.input.accuracyM,
        radiusM: venue.checkinRadiusM,
        verificationSkipped: decision.verificationSkipped,
      },
    });

    return decision;
  });
}
