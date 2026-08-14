import type { MatchStatus } from "@campus-ball/shared";

export const DEMO_MATCH_ID = "40000000-0000-4000-8000-000000000001";
export const DEMO_MATCH_SLUG = "match-on";
export const DEMO_MATCH_HREF = `/m/${DEMO_MATCH_SLUG}`;
export const DEMO_VENUE_ID = "30000000-0000-4000-8000-000000000001";
export const DEMO_KICKOFF = new Date("2026-08-15T20:00:00.000Z");

const PUBLIC_STATUSES = new Set<MatchStatus>([
  "filling",
  "locked",
  "at_risk",
  "live",
  "completed",
  "settled",
  "cancelled",
]);

export function demoMatchHrefFor(
  match: { slug: string; status: MatchStatus } | null,
): string | null {
  return match?.slug === DEMO_MATCH_SLUG && PUBLIC_STATUSES.has(match.status)
    ? DEMO_MATCH_HREF
    : null;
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
