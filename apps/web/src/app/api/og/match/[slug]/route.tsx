import { getDb } from "@campus-ball/db";
import { publicMatchSchema, type PublicMatch } from "@campus-ball/shared/contract";
import { APP_NAME, LOCALE, TIMEZONE } from "@campus-ball/shared/config";
import { ImageResponse } from "next/og";

import {
  MatchCard,
  type MatchCardProps,
  type MatchCardRole,
  type MatchCardState,
} from "@/og/MatchCard";
import { ApiError } from "@/server/errors";
import { getPublicMatch } from "@/server/match/guest";

export const runtime = "nodejs";

const cardRoles = ["ball", "cones", "bibs"] as const;

function formatKickoff(kickoffAt: string, timeZone: string): Pick<MatchCardProps, "dayLabel" | "kickoffTime"> {
  const date = new Date(kickoffAt);
  const dayLabel = new Intl.DateTimeFormat(LOCALE, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone,
  }).format(date);
  const kickoffTime = new Intl.DateTimeFormat(LOCALE, {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone,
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
    ...formatKickoff(match.kickoffAt, match.timezone),
    confirmedCount: match.counts.confirmed,
    state: cardState(match),
    playersNeeded,
    roles,
  };
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const { slug } = await params;
  let match: PublicMatch;
  try {
    const parsedMatch = publicMatchSchema.safeParse(await getPublicMatch(getDb(), slug));
    if (!parsedMatch.success) {
      return new Response("Invalid match data", { status: 502 });
    }
    match = parsedMatch.data;
  } catch (error) {
    if (error instanceof ApiError && error.code === "not_found") {
      return new Response("Match not found", { status: 404 });
    }
    throw error;
  }

  return new ImageResponse(<MatchCard {...cardProps(match)} />, {
    width: 1200,
    height: 630,
    headers: {
      "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
    },
  });
}
