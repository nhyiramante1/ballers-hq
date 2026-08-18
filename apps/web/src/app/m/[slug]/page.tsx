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

type Props = { params: Promise<{ slug: string }> };

/**
 * Wrapped in `cache` because Next calls this twice per request — once for
 * generateMetadata and once for the page body. Un-cached that is two lookups on the
 * most-shared page in the product, which is the one posted into the group chat.
 * The cache is per-request, so counts stay live between requests.
 */
const getMatch = cache(async (slug: string) => {
  try {
    return await getPublicMatch(getDb(), slug);
  } catch (cause) {
    if (cause instanceof ApiError && cause.code === "not_found") notFound();
    throw cause;
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const match = await getMatch(slug);
  const title = `${match.venueName} match`;
  const description = `${match.counts.confirmed} confirmed for football at ${match.venueName}.`;
  return { title, description, openGraph: { title, description, images: [`/api/og/match/${slug}`] } };
}

export default async function PublicMatchPage({ params }: Props) {
  const { slug } = await params;
  const match = await getMatch(slug);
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
