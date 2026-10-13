import type { Metadata } from "next";

export function matchMetadata({
  slug,
  venueName,
  confirmedCount,
  resultPoster = false,
}: {
  slug: string;
  venueName: string;
  confirmedCount: number;
  /** A finished match previews as the 1080x1350 result Poster rather than the 1200x630 fixture card. */
  resultPoster?: boolean;
}): Metadata {
  const title = `${venueName} match`;
  const description = `${confirmedCount} confirmed for football at ${venueName}.`;
  const image = {
    url: `/api/og/match/${slug}`,
    width: resultPoster ? 1080 : 1200,
    height: resultPoster ? 1350 : 630,
    alt: resultPoster ? `${venueName} match result` : `${venueName} match poster`,
  };

  return {
    title,
    description,
    openGraph: { title, description, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}
