// One-off "rate your teammates" push for the Mon 12 Oct 4pm match. Recipients: players who took part
// (checked in or marked present) and have an account, minus anyone who has already rated.
// Sent through the app's own sender, so Match notifications settings and device modes still apply.
// Default: lists recipients only. SEND=1 sends it once.
import { and, eq, inArray, isNotNull, or } from "drizzle-orm";
import { getDb, matchPlayers, matches, profiles, ratings } from "@campus-ball/db";
import { sendMatchNotification } from "@/server/push/transactional";
import { apnsSender } from "@/server/push/runtime";

const MATCH = "f35572a8-af06-4fec-ae41-19d04fef837c";
const db = getDb();
const [match] = await db.select({ slug: matches.slug, revealAt: matches.ratingsRevealAt }).from(matches).where(eq(matches.id, MATCH));
if (!match?.slug) throw new Error("match not found");
const took = await db.select({ userId: matchPlayers.userId, name: profiles.displayName }).from(matchPlayers)
  .leftJoin(profiles, eq(profiles.userId, matchPlayers.userId))
  .where(and(eq(matchPlayers.matchId, MATCH), isNotNull(matchPlayers.userId),
    or(isNotNull(matchPlayers.checkedInAt), inArray(matchPlayers.attendance, ["present", "late"]))));
const rated = new Set((await db.selectDistinct({ raterId: ratings.raterId }).from(ratings).where(eq(ratings.matchId, MATCH))).map((r) => r.raterId));
const recipients = took.filter((p) => p.userId && !rated.has(p.userId));
console.log(`ratings close ${match.revealAt?.toISOString()}; already rated: ${rated.size}`);
console.log(`would notify ${recipients.length}: ${recipients.map((p) => p.name ?? "?").join(", ")}`);
if (process.env.SEND === "1") {
  const result = await sendMatchNotification(db, apnsSender(), recipients.map((p) => p.userId!), {
    title: "Rate your teammates",
    body: "Today's match is done. Rate who you played with before 4:40pm tomorrow so everyone gets their result.",
    slug: match.slug,
  }, { matchId: MATCH });
  console.log("SENT", JSON.stringify(result));
} else {
  console.log("dry run: nothing sent (run with SEND=1 to send)");
}
process.exit(0);
