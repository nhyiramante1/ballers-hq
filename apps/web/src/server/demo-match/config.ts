import type { MatchStatus } from "@campus-ball/shared";
import { APP_NAME } from "@campus-ball/shared/config";
import { zonedParts, zonedWallTimeToUtc } from "@campus-ball/shared/time";

export const DEMO_MATCH_ID = "40000000-0000-4000-8000-000000000001";
export const DEMO_MATCH_SLUG = "match-on";
export const DEMO_MATCH_HREF = `/m/${DEMO_MATCH_SLUG}`;
export const DEMO_VENUE_ID = "30000000-0000-4000-8000-000000000001";
export const DEMO_HOST_ID = "50000000-0000-4000-8000-000000000001";
export const DEMO_HOST_EMAIL = "demo-host@campus-ball.invalid";
export const DEMO_HOST_NAME = `${APP_NAME} Demo`;

export function isDemoMatchSlug(slug: string): boolean {
  return slug === DEMO_MATCH_SLUG;
}

export function isDemoHost(userId: string | null): boolean {
  return userId === DEMO_HOST_ID;
}

export function excludeDemoMatches<T extends { hostId: string }>(rows: readonly T[]): T[] {
  return rows.filter((row) => !isDemoHost(row.hostId));
}

export function demoAttendanceExclusionReason(hostId: string | null): "demo_match" | null {
  return isDemoHost(hostId) ? "demo_match" : null;
}

const LANDING_STATUSES = new Set<MatchStatus>([
  "filling",
  "locked",
  "at_risk",
]);

export function demoMatchHrefFor(
  match: { slug: string; status: MatchStatus; kickoffAt: Date } | null,
  now = new Date(),
): string | null {
  if (!match || !isDemoMatchSlug(match.slug)) return null;

  return LANDING_STATUSES.has(match.status) && match.kickoffAt.getTime() > now.getTime()
    ? DEMO_MATCH_HREF
    : null;
}

/** The next Saturday at 4 PM where the squad plays, including today before 4 PM. */
export function nextDemoKickoff(now = new Date()): Date {
  const local = zonedParts(now);
  const calendar = new Date(Date.UTC(local.year, local.month - 1, local.day));
  let daysUntilSaturday = (6 - calendar.getUTCDay() + 7) % 7;
  if (daysUntilSaturday === 0 && local.hour >= 16) daysUntilSaturday = 7;
  calendar.setUTCDate(calendar.getUTCDate() + daysUntilSaturday);
  return zonedWallTimeToUtc({
    year: calendar.getUTCFullYear(),
    month: calendar.getUTCMonth() + 1,
    day: calendar.getUTCDate(),
    hour: 16,
  });
}

export function demoSchedule(now = new Date()): { kickoffAt: Date; lockedAt: Date } {
  return { kickoffAt: nextDemoKickoff(now), lockedAt: new Date(now) };
}

export type DemoPlayerSeed = {
  id: string;
  matchId: string;
  userId?: string;
  guestName?: string;
  guestSnap?: string;
  rsvp: "in";
  source: "app" | "host_added" | "web_guest";
  isVerified: boolean;
};

export function demoPlayerSeeds(hostId: string): DemoPlayerSeed[] {
  const confirmedGuests = Array.from({ length: 9 }, (_, index): DemoPlayerSeed => ({
    id: `41000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    matchId: DEMO_MATCH_ID,
    guestName: `Demo player ${index + 2}`,
    rsvp: "in",
    source: "host_added",
    isVerified: true,
  }));
  const pendingGuests = Array.from({ length: 2 }, (_, index): DemoPlayerSeed => ({
    id: `42000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    matchId: DEMO_MATCH_ID,
    guestName: `Pending guest ${index + 1}`,
    guestSnap: `pendingguest${index + 1}`,
    rsvp: "in",
    source: "web_guest",
    isVerified: false,
  }));

  return [{
    id: "41000000-0000-4000-8000-000000000000",
    matchId: DEMO_MATCH_ID,
    userId: hostId,
    rsvp: "in",
    source: "app",
    isVerified: true,
  }, ...confirmedGuests, ...pendingGuests];
}
