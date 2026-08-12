import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ApiClientError, createMockApi } from "@campus-ball/shared/mock";

import { PublicMatchView } from "@/components/public-match/public-match-view";

type Props = { params: Promise<{ slug: string }> };

async function getMatch(slug: string) {
  try {
    return await createMockApi().getPublicMatch(slug);
  } catch (cause) {
    if (cause instanceof ApiClientError && cause.code === "not_found") notFound();
    throw cause;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const match = await getMatch(slug);
  const title = `${match.venueName} match`;
  const description = `${match.counts.confirmed} confirmed for football at ${match.venueName}.`;
  return { title, description, openGraph: { title, description, images: [`/api/og/match/${slug}`] } };
}

export default async function PublicMatchPage({ params }: Props) {
  const { slug } = await params;
  return <PublicMatchView match={await getMatch(slug)} />;
}
