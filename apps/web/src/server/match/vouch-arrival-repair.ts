import { recomputeLatenessInTransaction } from "../rating/lateness";
import { createHash } from "node:crypto";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { events, matchPlayers, matches, type Db } from "@campus-ball/db";
import { checkInAttendance } from "@campus-ball/shared/match-rules";
import type { DbLike } from "./repository";

const REPAIR_KICKOFF = "2026-10-18T21:00:00.000Z";

async function plan(db: DbLike, matchId: string, playerIds?: readonly string[]) {
  const [match] = await db.select().from(matches).where(eq(matches.id, matchId));
  if (!match || match.kickoffAt.toISOString() !== REPAIR_KICKOFF) throw new Error("This repair is restricted to the October 18, 5 PM match");
  const players = await db.select().from(matchPlayers).where(and(eq(matchPlayers.matchId, matchId), playerIds ? inArray(matchPlayers.id, [...playerIds]) : undefined));
  if (playerIds && players.length !== playerIds.length) throw new Error("All selected player rows must belong to this match");
  const history = await db.select().from(events).where(and(eq(events.matchId, matchId), inArray(events.kind, ["attendance.vouched", "attendance.vouch_undone"])))
    .orderBy(desc(events.createdAt), desc(events.id));
  return players.sort((first, second) => first.id.localeCompare(second.id)).flatMap(player => {
    const event = history.find(event => event.payload !== null && typeof event.payload === "object" &&
      "playerId" in event.payload && event.payload.playerId === player.id);
    if (!event || event.kind !== "attendance.vouched" || player.checkedInAt !== null ||
      (player.attendance !== "present" && player.attendance !== "late")) {
      if (playerIds) throw new Error("Selected row is not an active legacy vouch without an arrival time");
      return [];
    }
    return [{ matchId, slug: match.slug, playerId: player.id, userId: player.userId,
      kickoffAt: match.kickoffAt.toISOString(), arrivedAt: event.createdAt.toISOString(),
      previousAttendance: player.attendance, attendance: checkInAttendance(match.kickoffAt, event.createdAt),
      minutesLate: Math.max(0, Math.floor((event.createdAt.getTime() - match.kickoffAt.getTime()) / 60_000)),
    }];
  });
}

export async function repairVouchArrivals(db: Db, options: {
  matchId: string; playerIds?: readonly string[]; apply?: boolean; expectedFingerprint?: string;
}) {
  if (options.playerIds && (options.playerIds.length === 0 || new Set(options.playerIds).size !== options.playerIds.length)) throw new Error("Select distinct player IDs from the owner-reviewed match");
  if (options.apply && !/^[0-9a-f]{64}$/.test(options.expectedFingerprint ?? "")) throw new Error("Apply requires the reviewed dry-run fingerprint");
  const initial = await plan(db, options.matchId, options.playerIds);
  const fingerprint = createHash("sha256").update(JSON.stringify(initial)).digest("hex");
  if (!options.apply) return { mode: "dry-run", fingerprint, rows: initial, changed: 0 };
  if (fingerprint !== options.expectedFingerprint) throw new Error("Repair candidates changed; review a new dry run");
  return db.transaction(async tx => {
    await tx.select({ id: matches.id }).from(matches).where(eq(matches.id, options.matchId)).for("update");
    const rows = await plan(tx, options.matchId, options.playerIds);
    if (JSON.stringify(rows) !== JSON.stringify(initial)) throw new Error("Attendance changed; review a new dry run");
    for (const row of rows) {
      const updated = await tx.update(matchPlayers).set({ checkedInAt: new Date(row.arrivedAt), attendance: row.attendance, updatedAt: new Date() })
        .where(and(eq(matchPlayers.matchId, row.matchId), eq(matchPlayers.id, row.playerId), isNull(matchPlayers.checkedInAt), eq(matchPlayers.attendance, row.previousAttendance)))
        .returning({ id: matchPlayers.id });
      if (updated.length !== 1) throw new Error("Attendance changed; rolling back the complete repair");
      await tx.insert(events).values({ kind: "attendance.vouch_arrival_repaired", matchId: row.matchId, userId: row.userId,
        payload: { playerId: row.playerId, arrivedAt: row.arrivedAt, attendance: row.attendance, repairFingerprint: fingerprint } });
    }
    await recomputeLatenessInTransaction(tx, { matchId: options.matchId, reason: `Vouch arrival repair ${fingerprint}`, now: new Date() });
    return { mode: "applied", fingerprint, rows, changed: rows.length };
  });
}
