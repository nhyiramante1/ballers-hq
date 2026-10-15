import { createHash } from "node:crypto";
import { and, asc, eq, inArray, isNotNull, lt, sql } from "drizzle-orm";
import { events, matchPlayers, matches, type Db } from "@campus-ball/db";
import { LATE_AFTER_MS } from "@campus-ball/shared/match-rules";
import type { DbLike } from "./repository";

export type LateRepairRow = {
  playerId: string; matchId: string; slug: string; userId: string | null;
  kickoffAt: Date; checkedInAt: Date | null;
};

const candidate = and(eq(matchPlayers.attendance, "late"), isNotNull(matchPlayers.checkedInAt),
  lt(matchPlayers.checkedInAt, sql`${matches.kickoffAt} + (${LATE_AFTER_MS} * interval '1 millisecond')`));

async function candidates(db: DbLike, playerIds?: string[]): Promise<LateRepairRow[]> {
  return db.select({ playerId: matchPlayers.id, matchId: matches.id, slug: matches.slug,
    userId: matchPlayers.userId, kickoffAt: matches.kickoffAt, checkedInAt: matchPlayers.checkedInAt,
  }).from(matchPlayers).innerJoin(matches, eq(matches.id, matchPlayers.matchId))
    .where(and(candidate, playerIds ? inArray(matchPlayers.id, playerIds) : undefined))
    .orderBy(asc(matches.id), asc(matchPlayers.id));
}

export function lateRepairFingerprint(rows: readonly LateRepairRow[]): string {
  return createHash("sha256").update(JSON.stringify(rows.map(row => ({ ...row,
    kickoffAt: row.kickoffAt.toISOString(), checkedInAt: row.checkedInAt?.toISOString() ?? null,
  })))).digest("hex");
}

/** Dry-run has SELECTs only. Apply requires the owner's reviewed dry-run fingerprint. */
export async function repairLateThreshold(db: Db, options: {
  apply?: boolean; expectedFingerprint?: string; now?: Date;
} = {}): Promise<{ mode: "dry-run" | "applied"; fingerprint: string; rows: LateRepairRow[]; changed: number }> {
  if (options.apply && !/^[0-9a-f]{64}$/.test(options.expectedFingerprint ?? "")) {
    throw new Error("Apply requires --expect with the fingerprint from an owner-reviewed dry run");
  }
  const initial = await candidates(db);
  const fingerprint = lateRepairFingerprint(initial);
  if (!options.apply) return { mode: "dry-run", fingerprint, rows: initial, changed: 0 };
  if (fingerprint !== options.expectedFingerprint) throw new Error("Candidates changed; run and review a fresh dry run");
  if (initial.length === 0) return { mode: "applied", fingerprint, rows: [], changed: 0 };

  return db.transaction(async (tx) => {
    // Same match-first lock order as normal attendance writes; then revalidate the exact approved rows.
    await tx.select({ id: matches.id }).from(matches)
      .where(inArray(matches.id, [...new Set(initial.map(row => row.matchId))]))
      .orderBy(asc(matches.id)).for("update");
    await tx.select({ id: matchPlayers.id }).from(matchPlayers)
      .where(inArray(matchPlayers.id, initial.map(row => row.playerId)))
      .orderBy(asc(matchPlayers.id)).for("update");
    const rows = await candidates(tx, initial.map(row => row.playerId));
    if (lateRepairFingerprint(rows) !== fingerprint) throw new Error("Candidates changed while acquiring locks; nothing applied");
    const now = options.now ?? new Date();
    for (const row of rows) {
      const updated = await tx.update(matchPlayers).set({ attendance: "present", updatedAt: now })
        .where(and(eq(matchPlayers.id, row.playerId), eq(matchPlayers.attendance, "late"),
          eq(matchPlayers.checkedInAt, row.checkedInAt!))).returning({ id: matchPlayers.id });
      if (updated.length !== 1) throw new Error("Attendance changed; rolling back the complete repair");
      await tx.insert(events).values({ kind: "attendance.late_threshold_corrected", matchId: row.matchId,
        userId: row.userId, createdAt: now, payload: { playerId: row.playerId, previousAttendance: "late",
          attendance: "present", checkedInAt: row.checkedInAt!.toISOString(), kickoffAt: row.kickoffAt.toISOString(),
          lateAfterMs: LATE_AFTER_MS, repairFingerprint: fingerprint } });
    }
    return { mode: "applied", fingerprint, rows, changed: rows.length };
  });
}
