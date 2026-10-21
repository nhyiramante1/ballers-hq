import { getDb } from "@campus-ball/db";
import { publicMatchSchema, type PublicMatch } from "@campus-ball/shared/contract";
import { APP_NAME, LOCALE } from "@campus-ball/shared/config";
import { ImageResponse } from "next/og";
import { loadPodiumShirtSources } from '@/og/podium-assets.server';

import {
  MatchCard,
  type MatchCardProps,
  type MatchCardRole,
  type MatchCardState,
} from "@/og/MatchCard";
import {
  ResultPoster,
  resultPosterSize,
  type ResultPosterFormat,
  type ResultPosterTheme,
} from "@/og/ResultPoster";
import {
  loadResultPosterCrestSources,
  resultPosterAppIcon,
  resultPosterBoldFont,
} from "@/og/result-poster-assets.server";
import { ApiError } from "@/server/errors";
import { getPublicMatch } from "@/server/match/guest";
import { loadResultCardData } from "@/server/match/result-card";
import { resultCardCacheHeaders } from "@/server/match/result-card-version";

export const runtime = "nodejs";

const cardRoles = ["ball", "cones", "bibs"] as const;

export function formatKickoff(kickoffAt: string, timeZone: string): Pick<MatchCardProps, "dayLabel" | "kickoffTime"> {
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

export function resultPosterOptions(request: Request): {
  format: ResultPosterFormat;
  theme: ResultPosterTheme;
} {
  const query = new URL(request.url).searchParams;
  return {
    format: query.get("format") === "story" ? "story" : "feed",
    theme: query.get("theme") === "light" ? "light" : "dark",
  };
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
  request: Request,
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

  const finished = match.status === "completed" || match.status === "settled";
  if (finished) {
    const card = await loadResultCardData(getDb(), slug);
    if (card) {
      const options = resultPosterOptions(request);
      const size = resultPosterSize(options.format);
      const [crestSources, appIconSrc, boldFont, shirtSources] = await Promise.all([
        loadResultPosterCrestSources([card.squad?.crest, card.home.crest, card.away?.crest]),
        resultPosterAppIcon,
        resultPosterBoldFont,
        loadPodiumShirtSources([card.home.kit,card.away?.kit].filter((colour): colour is NonNullable<typeof colour> => Boolean(colour))),
      ]);
      return new ImageResponse(
        <ResultPoster
          match={match}
          card={{ ...card, result: match.result ?? null }}
          crestSources={crestSources}
          shirtSources={shirtSources}
          appIconSrc={appIconSrc}
          {...formatKickoff(match.kickoffAt, match.timezone)}
          {...options}
        />,
        {
          ...size,
          fonts: [{ name: "Inter", data: boldFont, weight: 700, style: "normal" }],
          headers: resultCardCacheHeaders(new URL(request.url).searchParams.get("v"), card.version),
        },
      );
    }
  }

  return new ImageResponse(<MatchCard {...cardProps(match)} />, {
    width: 1200,
    height: 630,
    headers: { 'Cache-Control': 'no-store', 'CDN-Cache-Control': 'no-store', 'Vercel-CDN-Cache-Control': 'no-store' },
  });
}
