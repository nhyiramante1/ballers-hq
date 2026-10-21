import { CHECKIN_OPENS_MINUTES_BEFORE } from '@campus-ball/shared';
import { lineupClosesAt } from '@campus-ball/shared/match-rules';

export function needsOgCheckInTap(profile: { isFoundingMember?: boolean | null; ogBadgeRevealedAt?: string | null }): boolean {
  return profile.isFoundingMember === true && !profile.ogBadgeRevealedAt;
}

/** A missing profile must never bypass the founder's explicit check-in. */
export async function performAutomaticArrival(profile: Parameters<typeof needsOgCheckInTap>[0], actions: {
  nudge(): Promise<unknown>; checkIn(): Promise<unknown>;
}): Promise<'nudged' | 'checked_in'> {
  if (needsOgCheckInTap(profile)) { await actions.nudge(); return 'nudged'; }
  await actions.checkIn();
  return 'checked_in';
}

type AutomaticCheckInMatch = {
  id: string;
  status: string;
  kickoffAt: string;
  durationMin: number;
  endedAt?: string | null;
  venue: { lat: number; lng: number; checkinRadiusM: number };
  viewer: { rsvp: string | null; canCheckIn: boolean; hasCheckedIn: boolean };
};

type Coordinates = {
  latitude: number;
  longitude: number;
  accuracy?: number | null;
};

const CLOSED = new Set(['draft', 'settled', 'cancelled']);

/** Client-side eligibility is only a quiet preflight; the check-in endpoint remains authoritative. */
export function automaticCheckInCandidate(match: AutomaticCheckInMatch, now: Date): boolean {
  if (CLOSED.has(match.status)) return false;
  if (match.viewer.rsvp !== 'in' || match.viewer.hasCheckedIn || !match.viewer.canCheckIn) return false;
  const kickoff = new Date(match.kickoffAt);
  if (Number.isNaN(kickoff.getTime())) return false;
  const opensAt = new Date(kickoff.getTime() - CHECKIN_OPENS_MINUTES_BEFORE * 60_000);
  const endedAt = match.endedAt ? new Date(match.endedAt) : null;
  return now >= opensAt && now < lineupClosesAt(kickoff, match.durationMin, endedAt);
}

/** Haversine distance, used only to avoid a visible or network change while outside the venue. */
export function isInsideCheckInRadius(coords: Coordinates, venue: AutomaticCheckInMatch['venue']): boolean {
  if (coords.accuracy == null || !Number.isFinite(coords.accuracy) || coords.accuracy > venue.checkinRadiusM) {
    return false;
  }
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const lat1 = radians(coords.latitude);
  const lat2 = radians(venue.lat);
  const deltaLat = radians(venue.lat - coords.latitude);
  const deltaLng = radians(venue.lng - coords.longitude);
  const a = Math.sin(deltaLat / 2) ** 2
    + Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2;
  const distanceM = 6_371_000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return distanceM <= venue.checkinRadiusM;
}

/** One ledger lives for one foreground session. Claiming before I/O prevents racing screen loads. */
export function createAutomaticCheckInLedger() {
  const attempted = new Set<string>();
  return {
    claim(matchId: string): boolean {
      if (attempted.has(matchId)) return false;
      attempted.add(matchId);
      return true;
    },
    beginAppOpen(): void {
      attempted.clear();
    },
  };
}
