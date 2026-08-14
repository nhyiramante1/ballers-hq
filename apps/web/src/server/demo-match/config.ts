import type { MatchStatus } from "@campus-ball/shared";
import { TIMEZONE } from "@campus-ball/shared/config";

export const DEMO_MATCH_ID = "40000000-0000-4000-8000-000000000001";
export const DEMO_MATCH_SLUG = "match-on";
export const DEMO_MATCH_HREF = `/m/${DEMO_MATCH_SLUG}`;
export const DEMO_VENUE_ID = "30000000-0000-4000-8000-000000000001";

const LANDING_STATUSES = new Set<MatchStatus>([
  "filling",
  "locked",
  "at_risk",
]);

export function demoMatchHrefFor(
  match: { slug: string; status: MatchStatus; kickoffAt: Date } | null,
  now = new Date(),
): string | null {
  return match?.slug === DEMO_MATCH_SLUG &&
    LANDING_STATUSES.has(match.status) &&
    match.kickoffAt.getTime() > now.getTime()
    ? DEMO_MATCH_HREF
    : null;
}

type ZonedParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

function zonedParts(date: Date): ZonedParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hourCycle: "h23",
  }).formatToParts(date);
  const value = (kind: Intl.DateTimeFormatPartTypes): number => {
    const part = parts.find((candidate) => candidate.type === kind)?.value;
    if (!part) throw new Error(`Could not format ${kind} in ${TIMEZONE}`);
    return Number(part);
  };
  return {
    year: value("year"),
    month: value("month"),
    day: value("day"),
    hour: value("hour"),
    minute: value("minute"),
    second: value("second"),
  };
}

function localWallTimeToUtc(parts: ZonedParts): Date {
  const desired = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  let candidate = new Date(desired);
  // Re-evaluating handles the case where the first UTC guess lands on the other
  // side of a daylight-saving transition in the target timezone.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const observed = zonedParts(candidate);
    const observedAsUtc = Date.UTC(
      observed.year,
      observed.month - 1,
      observed.day,
      observed.hour,
      observed.minute,
      observed.second,
    );
    candidate = new Date(candidate.getTime() + desired - observedAsUtc);
  }
  return candidate;
}

/** The next Saturday at 4 PM where the squad plays, including today before 4 PM. */
export function nextDemoKickoff(now = new Date()): Date {
  const local = zonedParts(now);
  const calendar = new Date(Date.UTC(local.year, local.month - 1, local.day));
  let daysUntilSaturday = (6 - calendar.getUTCDay() + 7) % 7;
  if (daysUntilSaturday === 0 && local.hour >= 16) daysUntilSaturday = 7;
  calendar.setUTCDate(calendar.getUTCDate() + daysUntilSaturday);
  return localWallTimeToUtc({
    year: calendar.getUTCFullYear(),
    month: calendar.getUTCMonth() + 1,
    day: calendar.getUTCDate(),
    hour: 16,
    minute: 0,
    second: 0,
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
