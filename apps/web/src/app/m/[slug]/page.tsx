import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ApiClientError, createMockApi } from "@campus-ball/shared/mock";

import { PublicMatchView } from "@/components/public-match/public-match-view";
import { GuestTapInForm } from "@/components/public-match/guest-tap-in-form";

type Props = { params: Promise<{ slug: string }> };

/**
 * Wrapped in `cache` because Next calls this twice per request — once for
 * generateMetadata and once for the page body. Un-cached that is two lookups on the
 * most-shared page in the product, which is the one posted into the group chat.
 * The cache is per-request, so counts stay live between requests.
 */
const getMatch = cache(async (slug: string) => {
  try {
    return await createMockApi().getPublicMatch(slug);
  } catch (cause) {
    if (cause instanceof ApiClientError && cause.code === "not_found") notFound();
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
  return (
    <>
      <PublicMatchView match={match} />
      {/* Must track PublicMatchView's max width — the form reads as part of the same
          poster column, and a wider wrapper puts a visible step under it. */}
      <div className="mx-auto w-full max-w-xl px-5 pb-12 sm:px-8">
        <GuestTapInForm match={match} />
      </div>
    </>
  );
}
