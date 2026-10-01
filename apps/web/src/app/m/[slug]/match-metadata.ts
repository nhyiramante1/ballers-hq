import type { Metadata } from "next";

export function matchMetadata({
  slug,
  venueName,
  confirmedCount,
}: {
  slug: string;
  venueName: string;
  confirmedCount: number;
}): Metadata {
  const title = `${venueName} match`;
  const description = `${confirmedCount} confirmed for football at ${venueName}.`;
  const image = `/api/og/match/${slug}`;

  return {
    title,
    description,
    openGraph: { title, description, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}
