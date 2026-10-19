import { and, asc, eq, isNull } from "drizzle-orm";
import { matchPlayers, matchRoles, matches, events, squads } from "@campus-ball/db";
import type { Db } from "@campus-ball/db";
import { ApiError } from "../errors";
import type { MatchFacts, PlayerFacts, RoleFacts } from "./state";

/** Either the pool handle or a transaction handle — every helper works with both. */
export type DbLike = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

export type LoadedMatch = {
  /** Locked source row for write paths that own facts beyond the lifecycle projection. */
  match?: typeof matches.$inferSelect;
  facts: MatchFacts;
  players: (PlayerFacts & { id: string; userId: string | null; rsvpAt: Date; firstCommittedAt?: Date | null; commitmentTracked?: boolean; arrangedArrivalAt?: Date | null; checkedInAt?: Date | null })[];
  roles: RoleFacts[];
};

/** The lifecycle facts `deriveStatus` reads, from a match row. Shared by locked and plain reads. */
export function matchFactsFromRow(row: typeof matches.$inferSelect): LoadedMatch["facts"] {
  return {
    // `status` on the row is a cached projection for querying; the authoritative
    // value is always derived. See state.ts.
    publishedAt: row.status === "draft" ? null : row.createdAt,
    cancelledAt: row.cancelledAt,
    lockedAt: row.lockedAt,
    kickoffAt: row.kickoffAt,
    durationMin: row.durationMin,
    endedAt: row.endedAt,
    minPlayers: row.minPlayers,
    maxPlayers: row.maxPlayers,
    ratingsRevealedAt: row.ratingsRevealedAt,
    homeSquadId: row.squadId,
    awaySquadId: row.awaySquadId,
    opponentName: row.opponentName,
    awaySquadAcceptedAt: row.awaySquadAcceptedAt,
    homeMinPlayers: row.homeMinPlayers,
    awayMinPlayers: row.awayMinPlayers,
  };
}

/**
 * Loads a match and takes a row-level lock on it for the rest of the transaction.
 *
 * This lock is the whole concurrency story. Two people tapping in at the same instant
 * would otherwise both read "9 confirmed", both write, and both conclude they were the
 * one who tipped it over — sending two "MATCH IS ON" pushes, or worse, deriving
 * different statuses. Serialising on the match row makes the read-modify-write atomic.
 * Every write path for a match must go through this.
 */
export async function loadMatchForUpdate(
  tx: DbLike,
  matchId: string,
): Promise<LoadedMatch> {
  const [row] = await tx
    .select()
    .from(matches)
    .where(eq(matches.id, matchId))
    .for("update");

  if (!row) throw new ApiError("not_found", "Match not found");

  await assertMatchSquadsAvailable(tx, row);

  const playerRows = await tx
    .select()
    .from(matchPlayers)
    .where(eq(matchPlayers.matchId, matchId))
    .orderBy(asc(matchPlayers.rsvpAt));

  const roleRows = await tx
    .select()
    .from(matchRoles)
    .where(eq(matchRoles.matchId, matchId));

  return {
    match: row,
    facts: matchFactsFromRow(row),
    players: playerRows.map((p) => ({
      id: p.id,
      userId: p.userId,
      rsvp: p.rsvp,
      isVerified: p.isVerified,
      squadId: p.squadId,
      rsvpAt: p.rsvpAt,
      firstCommittedAt: p.firstCommittedAt,
      commitmentTracked: p.commitmentTracked,
      arrangedArrivalAt: p.arrangedArrivalAt,
      checkedInAt: p.checkedInAt,
    })),
    roles: roleRows.map((r) => ({
      kind: r.kind,
      isRequired: r.isRequired,
      claimedBy: r.claimedBy,
    })),
  };
}

/** Direct writes share this refusal; the list-only degraded projection does not call it. */
export async function assertMatchSquadsAvailable(
  tx: DbLike,
  row: { squadId: string; awaySquadId: string | null; awaySquadAcceptedAt?: Date | null; kickoffAt?: Date },
): Promise<void> {
  const [activeSquad] = await tx
    .select({ id: squads.id })
    .from(squads)
    .where(and(eq(squads.id, row.squadId), isNull(squads.suspendedAt)));

  // Moderation removes a squad from every surface, including write paths addressed by a
  // previously known match id. List filtering alone would leave RSVP and guest actions live.
  if (!activeSquad) throw new ApiError("not_found", "Match not found");

  const unconfirmedHomeGame = row.awaySquadAcceptedAt === null && row.kickoffAt !== undefined && row.kickoffAt <= new Date();
  if (row.awaySquadId !== null && !unconfirmedHomeGame) {
    const [activeAwaySquad] = await tx
      .select({ id: squads.id })
      .from(squads)
      .where(and(eq(squads.id, row.awaySquadId), isNull(squads.suspendedAt)));
    if (!activeAwaySquad) throw new ApiError("not_found", "Match not found");
  }
}

export async function findPlayer(
  tx: DbLike,
  matchId: string,
  userId: string,
): Promise<{ id: string; rsvp: string; isVerified: boolean } | undefined> {
  const [row] = await tx
    .select()
    .from(matchPlayers)
    .where(and(eq(matchPlayers.matchId, matchId), eq(matchPlayers.userId, userId)));
  return row;
}

/**
 * Append-only. Reliability is derived from this log rather than stored as a mutable
 * number, so it stays recomputable and auditable — see PLAN.md §2.
 */
export async function recordEvent(
  tx: DbLike,
  event: {
    kind: string;
    matchId: string;
    userId?: string | null;
    payload?: unknown;
    createdAt?: Date;
  },
): Promise<void> {
  await tx.insert(events).values({
    kind: event.kind,
    matchId: event.matchId,
    userId: event.userId ?? null,
    payload: event.payload ?? null,
    ...(event.createdAt ? { createdAt: event.createdAt } : {}),
  });
}
