import { eq } from "drizzle-orm";
import { matches, type Db } from "@campus-ball/db";
import { DEMO_MATCH_SLUG, demoMatchHrefFor } from "./config";

export async function getDemoMatchHref(db: Db, now = new Date()): Promise<string | null> {
  const [match] = await db.select({
    slug: matches.slug,
    status: matches.status,
    kickoffAt: matches.kickoffAt,
  }).from(matches).where(eq(matches.slug, DEMO_MATCH_SLUG));
  return demoMatchHrefFor(match ?? null, now);
}
