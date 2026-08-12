import { publicMatchSchema, routes, type PublicMatch } from "@campus-ball/shared/contract";
import { APP_NAME, LOCALE, TIMEZONE } from "@campus-ball/shared/config";
import { ImageResponse } from "next/og";

import {
  MatchCard,
  type MatchCardProps,
  type MatchCardRole,
  type MatchCardState,
} from "@/og/MatchCard";

export const runtime = "nodejs";

const cardRoles = ["ball", "cones", "bibs"] as const;

function formatKickoff(kickoffAt: string): Pick<MatchCardProps, "dayLabel" | "kickoffTime"> {
  const date = new Date(kickoffAt);
  const dayLabel = new Intl.DateTimeFormat(LOCALE, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: TIMEZONE,
  }).format(date);
  const kickoffTime = new Intl.DateTimeFormat(LOCALE, {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: TIMEZONE,
  }).format(date);

  return { dayLabel, kickoffTime };
}

function cardState(match: PublicMatch): MatchCardState {
  if (match.status === "at_risk") {
    return "at_risk";
  }

  if (match.status === "locked" || match.status === "live") {
    return "locked";
  }

  return "filling";
}

function cardProps(match: PublicMatch): MatchCardProps {
  const playersNeeded = Math.max(match.minPlayers - match.counts.confirmed, 0);
  const roles: MatchCardRole[] = cardRoles.map((kind) => ({
    kind,
    claimed: match.roles.some((role) => role.kind === kind && role.claimedByName !== null),
  }));

  return {
    competition: APP_NAME,
    venueName: match.venueName,
    ...formatKickoff(match.kickoffAt),
    confirmedCount: match.counts.confirmed,
    state: cardState(match),
    playersNeeded,
    roles,
  };
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const { slug } = await params;
  const publicMatchUrl = new URL(routes.publicMatch(encodeURIComponent(slug)), request.url);
  const response = await fetch(publicMatchUrl, { cache: "no-store" });

  if (!response.ok) {
    return new Response("Match not found", { status: response.status });
  }

  const parsedMatch = publicMatchSchema.safeParse(await response.json());

  if (!parsedMatch.success) {
    return new Response("Invalid match data", { status: 502 });
  }

  return new ImageResponse(<MatchCard {...cardProps(parsedMatch.data)} />, {
    width: 1200,
    height: 630,
    headers: {
      "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
    },
  });
}
