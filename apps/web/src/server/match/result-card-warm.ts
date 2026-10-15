import { after } from "next/server";
import { eq } from "drizzle-orm";
import { matches, type Db } from "@campus-ball/db";
import { SITE_URL } from "@campus-ball/shared/config";
import { loadResultCardData } from "./result-card";

export async function warmResultCard(db: Db, matchId: string, send: typeof fetch = fetch): Promise<void> {
  const [match] = await db.select({ slug: matches.slug }).from(matches).where(eq(matches.id, matchId));
  if (!match) return;
  const card = await loadResultCardData(db, match.slug);
  if (!card?.version) return;
  const responses = await Promise.allSettled((["dark", "light"] as const).map(async (theme) => {
    // Fixed application origin, never the incoming Host/header or a user-supplied URL.
    const url = new URL(`/api/og/match/${encodeURIComponent(match.slug)}`, SITE_URL);
    url.searchParams.set("format", "feed");
    url.searchParams.set("theme", theme);
    url.searchParams.set("v", card.version!);
    const response = await send(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`Poster warm HTTP ${response.status}`);
    await response.arrayBuffer();
  }));
  if (responses.some((result) => result.status === "rejected")) console.warn("[result-card] Warm incomplete", { matchId });
}

/** Keep serverless work alive after the response; a bare void fetch can be frozen on return. */
export function scheduleResultCardWarm(db: Db, matchId: string): void {
  if (process.env.NODE_ENV === "test") return;
  try {
    after(() => warmResultCard(db, matchId).catch(() => {
      console.warn("[result-card] Warm failed", { matchId });
    }));
  } catch {
    // Maintenance scripts have no request lifetime to extend. Never fail a durable mutation.
  }
}
