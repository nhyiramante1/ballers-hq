import { cache } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getDb } from "@campus-ball/db";

import { PublicMatchView } from "@/components/public-match/public-match-view";
import { GuestTapInForm } from "@/components/public-match/guest-tap-in-form";
import { acceptsGuestTapIn, isInAppBrowser } from "@/view-models/public-match";
import { ApiError } from "@/server/errors";
import { getPublicMatch } from "@/server/match/guest";
import { getActiveSessionUserId } from "@/lib/session";

type Props = { params: Promise<{ slug: string }> };

/**
 * Wrapped in `cache` because Next calls this twice per request — once for
 * generateMetadata and once for the page body. Metadata deliberately asks as a stranger so
 * personalized names can never enter Open Graph output; an authenticated page body asks with
 * its viewer id. Those are different privacy projections and therefore different cache keys.
 * Counts remain live between requests.
 */
const getMatch = cache(async (slug: string, viewerId: string | null) => {
  try {
    return await getPublicMatch(getDb(), slug, viewerId);
  } catch (cause) {
    if (cause instanceof ApiError && cause.code === "not_found") notFound();
    throw cause;
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const match = await getMatch(slug, null);
  const title = `${match.venueName} match`;
  const resultPoster = match.status === "completed" || match.status === "settled";
  const description = resultPoster && match.rosterKind === "played"
    ? `${match.players.length} played football at ${match.venueName}.`
    : `${match.counts.confirmed} confirmed for football at ${match.venueName}.`;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: [{
        url: `/api/og/match/${slug}`,
        width: resultPoster ? 1080 : 1200,
        height: resultPoster ? 1350 : 630,
        alt: resultPoster ? `${match.venueName} match result` : `${match.venueName} match poster`,
      }],
    },
  };
}

export default async function PublicMatchPage({ params }: Props) {
  const { slug } = await params;
  const match = await getMatch(slug, await getActiveSessionUserId());
  // Passed as a slot rather than rendered beside the view. As a sibling it sat outside
  // the `main` landmark, so the one action a visitor without the app can take was
  // unreachable by landmark navigation — on the page whose entire premise is that its
  // readers do not have the app.
  // ...and withheld entirely once the server would refuse it. A cancelled match still
  // gets opened from a link someone shared days ago, and offering a stranger a form to
  // join something that is not happening is worse than offering nothing.
  // CV-92. This page already reads the database live per request (see `getMatch`'s
  // comment above), so reading a header costs nothing this route did not already pay.
  const userAgent = (await headers()).get("user-agent");
  return (
    <PublicMatchView
      match={match}
      guestAction={acceptsGuestTapIn(match.status) ? <GuestTapInForm match={match} /> : undefined}
      inAppBrowser={isInAppBrowser(userAgent)}
    />
  );
}
