// One-off: reset the owner's show rate by clearing attendance marks on chosen matches.
// Default: lists every finished match that counts toward the owner's show rate. Nothing changes.
// APPLY=1 MATCHES=<id-prefix,id-prefix,...> clears those matches' marks (attendance -> unknown, so
// they stop counting), records an audit event per match, and prints the new show rate.
// Use MATCHES=all-absent to clear every "no_show" mark instead of naming matches.
import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { events, getDb, matchPlayers, matches, users, venues } from "@campus-ball/db";
import { showRate } from "@campus-ball/shared/reliability";

const OWNER_EMAIL = "nhyiramante1@gmail.com";
const db = getDb();
const [owner] = await db.select({ id: users.id }).from(users).where(eq(users.email, OWNER_EMAIL));
if (!owner) throw new Error("owner account not found");

const load = () => db.select({
  playerId: matchPlayers.id, matchId: matches.id, attendance: matchPlayers.attendance,
  checkedInAt: matchPlayers.checkedInAt, kickoffAt: matches.kickoffAt, venue: venues.name,
}).from(matchPlayers)
  .innerJoin(matches, eq(matches.id, matchPlayers.matchId))
  .innerJoin(venues, eq(venues.id, matches.venueId))
  .where(and(eq(matchPlayers.userId, owner.id), ne(matchPlayers.attendance, "unknown")))
  .orderBy(desc(matches.kickoffAt));
const rate = (rows: Awaited<ReturnType<typeof load>>) =>
  rows.length === 0 ? null : showRate(rows.map((r) => ({ kickoffAt: r.kickoffAt, attendance: r.attendance as "present" | "late" | "no_show", checkedInAt: r.checkedInAt })));

const rows = (await load()).filter((r) => r.kickoffAt.getTime() < Date.now());
console.log(`current show rate ${rate(rows)?.toFixed(2) ?? "new"} over ${rows.length} matches`);
for (const r of rows) {
  console.log(`${r.matchId.slice(0, 8)}  ${r.kickoffAt.toISOString().slice(0, 16)}  ${r.attendance.padEnd(8)}  ${r.venue}`);
}

if (process.env.APPLY !== "1") {
  console.log("\ndry run: nothing changed. To clear, run with APPLY=1 and MATCHES=<prefixes> or MATCHES=all-absent");
  process.exit(0);
}
const wanted = (process.env.MATCHES ?? "").split(",").map((s) => s.trim()).filter(Boolean);
if (wanted.length === 0) throw new Error("set MATCHES");
const chosen = wanted[0] === "all-absent"
  ? rows.filter((r) => r.attendance === "no_show")
  : rows.filter((r) => wanted.some((p) => r.matchId.startsWith(p)));
if (chosen.length === 0) throw new Error("no matching matches");
await db.transaction(async (tx) => {
  await tx.update(matchPlayers).set({ attendance: "unknown", updatedAt: new Date() })
    .where(inArray(matchPlayers.id, chosen.map((r) => r.playerId)));
  for (const r of chosen) {
    await tx.insert(events).values({
      kind: "attendance.owner_reset", matchId: r.matchId, userId: owner.id,
      payload: { playerId: r.playerId, previous: r.attendance, reason: "owner test matches" },
    });
  }
});
const after = (await load()).filter((r) => r.kickoffAt.getTime() < Date.now());
console.log(`cleared ${chosen.length}; new show rate ${rate(after)?.toFixed(2) ?? "new"} over ${after.length} matches`);
process.exit(0);
