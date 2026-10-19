import { refreshProvisionalAutomaticLineup } from "../lineup/service";
import { arrivalAttendance } from "@campus-ball/shared/arrivals";
import { and, eq, isNull } from "drizzle-orm";
import { matchPlayers, matches, profiles, venues } from "@campus-ball/db";
import type { Db } from "@campus-ball/db";
import type { Attendance, CheckInInput, Rsvp } from "@campus-ball/shared";
import { env } from "@/lib/env";
import { ApiError } from "../errors";
import { loadMatchForUpdate, recordEvent } from "./repository";
import { countsAsConfirmed } from "./state";
import { checkInAttendance, lineupClosesAt } from "@campus-ball/shared/match-rules";
import { isFoundingMember } from "../player/service";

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
  endedAt?: Date | null;
  submitted: CheckInInput;
  venue: { lat: number; lng: number; checkinRadiusM: number };
  bypassGeofence?: boolean;
}): CheckInDecision {
  const opensAt = new Date(args.kickoffAt.getTime() - CHECKIN_LEAD_MS);
  const closesAt = lineupClosesAt(args.kickoffAt, args.durationMin, args.endedAt);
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
    attendance: checkInAttendance(args.kickoffAt, args.now),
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
        firstCommittedAt: matchPlayers.firstCommittedAt, arrangedArrivalAt: matchPlayers.arrangedArrivalAt, addedAfterFullTimeAt: matchPlayers.addedAfterFullTimeAt,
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
      endedAt: loaded.facts.endedAt,
      submitted: args.input,
      venue,
      bypassGeofence: env.checkInGeofenceBypass,
    });

    decision.attendance = arrivalAttendance(player, loaded.facts.kickoffAt, now);
    await tx
      .update(matchPlayers)
      .set({
        checkedInAt: now,
        attendance: decision.attendance,
        updatedAt: now,
      })
      .where(eq(matchPlayers.id, player.id));

    /**
     * **The founding badge is revealed by a completed check-in — CV-111.** Stamped inside the
     * same transaction as the check-in it rewards, so the two cannot disagree: there is no state
     * where somebody checked in and the reveal was lost, or was revealed without checking in.
     *
     * **`isNull` makes it set-once.** A second check-in must not move the timestamp — the reveal
     * is a moment, and re-stamping it would re-fire the popup for somebody who has already seen
     * it. The condition lives in the WHERE clause rather than in a read-then-write, so two
     * concurrent check-ins cannot both decide they were first.
     *
     * Eligibility is still the server's own `isFoundingMember` rule; a non-founder's row simply
     * does not match.
     */
    const [profile] = await tx
      .select({ createdAt: profiles.createdAt })
      .from(profiles)
      .where(eq(profiles.userId, args.userId));
    if (isFoundingMember(profile?.createdAt ?? null)) {
      await tx
        .update(profiles)
        .set({ ogBadgeRevealedAt: now, updatedAt: now })
        .where(and(eq(profiles.userId, args.userId), isNull(profiles.ogBadgeRevealedAt)));
    }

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

    // A scheduled-late player becomes lineup-eligible on check-in.
    await refreshProvisionalAutomaticLineup(tx, args.matchId, now);
    return decision;
  });
}
