import { createHash } from "node:crypto";
import type { ResultCardData } from "./result-card";
import { selectResultCardHeadline } from './result-card-headlines';

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))
      .map(([key, entry]) => [key, canonical(entry)]));
  }
  return value;
}

/** Bump the renderer namespace whenever poster art, fonts, or copy changes. No viewer-private data. */
export function resultCardVersion(card: ResultCardData, metadata: {
  venueName: string; kickoffAt: string; timezone: string; resultRevision: number;
  ratingsRevealedAt: string | null;
}): string {
  const { version: _ignored, ...renderData } = card;
  const headline = card.headline ?? selectResultCardHeadline({ matchId: card.id, venueName: metadata.venueName,
    title: card.title, homeName: card.home.name, awayName: card.away?.name ?? card.opponentName,
    result: card.result, score: card.score, attendance: card.playedCount, mvp: card.mvp,
    ratingsRevealed: card.ratingsRevealed, ratingHighlight: card.ratingHighlight, ordinal: card.headlineOrdinal,
    offAppOpponent: card.away === null && card.opponentName !== null });
  return `rp8-${createHash("sha256").update(JSON.stringify(canonical({ renderData, metadata, headline }))).digest("hex")}`;
}

/** Explicit CDN headers survive Vercel's stripping of s-maxage from browser Cache-Control. */
export function resultCardCacheHeaders(requested: string | null, current?: string): Record<string, string> {
  if (requested !== null && requested !== current) {
    return { "Cache-Control": "no-store", "CDN-Cache-Control": "no-store", "Vercel-CDN-Cache-Control": "no-store" };
  }
  const cache = requested !== null && current
    ? "public, max-age=31536000, immutable"
    : "public, max-age=60, stale-while-revalidate=86400";
  return { "Cache-Control": requested !== null && current ? cache : "public, max-age=60",
    "CDN-Cache-Control": cache, "Vercel-CDN-Cache-Control": cache,
    ...(current ? { "X-Result-Card-Version": current } : {}) };
}

/** Rating visibility can change after reveal; never persist those responses in shared caches. */
export function ratingCardCacheHeaders(current?: string): Record<string, string> {
  return { 'Cache-Control': 'no-store', 'CDN-Cache-Control': 'no-store', 'Vercel-CDN-Cache-Control': 'no-store', ...(current ? { 'X-Result-Card-Version': current } : {}) };
}
