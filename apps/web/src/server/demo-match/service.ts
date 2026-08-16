import { eq } from "drizzle-orm";
import { matches, type Db } from "@campus-ball/db";
import { DEMO_MATCH_SLUG, demoMatchHrefFor, demoSchedule } from "./config";

export async function getDemoMatchHref(db: Db, now = new Date()): Promise<string | null> {
  const [match] = await db.select({
    slug: matches.slug,
    status: matches.status,
    kickoffAt: matches.kickoffAt,
  }).from(matches).where(eq(matches.slug, DEMO_MATCH_SLUG));
  return demoMatchHrefFor(match ?? null, now);
}

export type DemoReseedResult =
  | { rolled: true; kickoffAt: string }
  | { rolled: false; reason: "not_seeded" };

/**
 * Moves the public demo match to the coming Saturday.
 *
 * **Why this exists.** The demo is a real row with a stored `kickoffAt`, and
 * `demoMatchHrefFor` hides it the moment that time passes. Nothing rolled it forward, so
 * the landing page's primary call to action — both "See a live match" buttons — vanished
 * every Saturday at 4pm and stayed gone until somebody re-ran the seed by hand. Found on
 * 2026-08-16 by reading production: the demo had kicked off the previous day and the CTA
 * had been absent for about twenty hours with nothing reporting it, because the page
 * degrades silently rather than breaking.
 *
 * **Deliberately much narrower than `seed-demo-match.ts`.** That script deletes the demo's
 * events, roles, players, ratings and attendance reports and rewrites them, which is right
 * for establishing the row and wrong for a job that fires unattended every day. Rolling the
 * clock forward needs none of it: the roster does not change. So this touches four columns
 * on one row and cannot affect anything else even if it runs when nobody expects it to.
 *
 * **Idempotent on purpose, so the schedule can be frequent.** `nextDemoKickoff` returns the
 * same upcoming Saturday every day of the week, and only rolls once Saturday 4pm has passed.
 * Running daily is therefore a no-op six days out of seven and gives six chances to recover
 * from a missed delivery before anyone would see a dead button.
 *
 * `status` and `cancelledAt` are reset with it. A demo that was left `cancelled` or aged
 * into `completed` would be hidden by `demoMatchHrefFor` just as surely as a stale kickoff,
 * and the whole point is that this cannot need a human again.
 */
export async function rollDemoMatchForward(
  db: Db,
  now = new Date(),
): Promise<DemoReseedResult> {
  const { kickoffAt, lockedAt } = demoSchedule(now);
  const [updated] = await db
    .update(matches)
    .set({ kickoffAt, lockedAt, status: "locked", cancelledAt: null, updatedAt: now })
    .where(eq(matches.slug, DEMO_MATCH_SLUG))
    .returning({ kickoffAt: matches.kickoffAt });

  // No row means the demo was never seeded in this environment. That is a legitimate
  // state — a preview deployment, a fresh database — and not something to throw about,
  // because a throwing webhook is one QStash retries and then reports as failing forever.
  if (!updated) return { rolled: false, reason: "not_seeded" };
  return { rolled: true, kickoffAt: updated.kickoffAt.toISOString() };
}
