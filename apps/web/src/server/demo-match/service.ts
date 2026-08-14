import { and, eq, ne } from "drizzle-orm";
import { matches, type Db } from "@campus-ball/db";
import { DEMO_MATCH_SLUG, demoMatchHrefFor } from "./config";

export async function getDemoMatchHref(db: Db): Promise<string | null> {
  const [match] = await db.select({ slug: matches.slug, status: matches.status })
    .from(matches).where(and(
      eq(matches.slug, DEMO_MATCH_SLUG),
      ne(matches.status, "draft"),
    ));
  return demoMatchHrefFor(match ?? null);
}
