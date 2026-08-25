import { and, eq, inArray } from "drizzle-orm";
import { events, matchPlayers, matches, profiles, squadMembers, type Db } from "@campus-ball/db";
import type { GenerateLineupInput, LineupAssignment, SaveLineupInput } from "@campus-ball/shared";
import { balanceLineup, lineupRosterIsStale } from "@campus-ball/shared/lineup";
import { countsAsConfirmed, isPastScheduledEnd } from "@campus-ball/shared/match-rules";

import { ApiError } from "../errors";
import { recordEvent, type DbLike } from "../match/repository";
import type { ApnsSender } from "../push/apns";
import { notifyLineupReleased } from "../push/match-events";
import { bestEffortApnsSender } from "../push/runtime";

type MatchRow = typeof matches.$inferSelect;

async function assertWriteAllowed(tx: DbLike, match: MatchRow, actorId: string, now: Date): Promise<void> {
  if (match.hostId !== actorId) {
    const [membership] = await tx.select({ role: squadMembers.role }).from(squadMembers).where(and(
      eq(squadMembers.squadId, match.squadId),
      eq(squadMembers.userId, actorId),
    ));
    if (membership?.role !== "owner" && membership?.role !== "manager") {
      throw new ApiError("forbidden", "Only the match host, squad owner, or squad manager can change the lineup");
    }
  }
  if (match.cancelledAt !== null) {
    throw new ApiError("match_cancelled", "This match was cancelled");
  }
  /**
   * **The lineup stays editable through the match — owner 2026-08-25.** It used to close at
   * kickoff, which is wrong about football: teams get rearranged after the whistle, and the
   * person doing the rearranging is exactly the host this guard is protecting the lineup for.
   *
   * It closes at the *scheduled end* instead, which is already the instant check-in closes at, so
   * the product now has one boundary rather than three. See `matchScheduledEnd`.
   */
  if (isPastScheduledEnd(now, match.kickoffAt, match.durationMin)) {
    throw new ApiError("rsvp_closed", "The lineup closes when the match ends");
  }
}

function assertCompleteAssignments(
  eligiblePlayerIds: readonly string[],
  assignments: readonly LineupAssignment[],
): void {
  const expected = [...eligiblePlayerIds].sort();
  const received = assignments.map((assignment) => assignment.playerId).sort();
  if (expected.length !== received.length || expected.some((id, index) => id !== received[index])) {
    throw new ApiError("lineup_conflict", "The roster changed. Refresh before saving the lineup");
  }

  const players = new Set<string>();
  const slots = new Set<string>();
  for (const assignment of assignments) {
    if (players.has(assignment.playerId)) {
      throw new ApiError("validation_failed", "A player may appear only once");
    }
    players.add(assignment.playerId);
    const slot = `${assignment.team}:${assignment.slot.position}:${assignment.slot.ordinal}`;
    if (slots.has(slot)) {
      throw new ApiError("validation_failed", "A lineup slot may be used only once");
    }
    slots.add(slot);
  }

  const teamSizes = (["a", "b"] as const).map((team) =>
    assignments.filter((assignment) => assignment.team === team).length);
  if (Math.abs((teamSizes[0] ?? 0) - (teamSizes[1] ?? 0)) > 1) {
    throw new ApiError("validation_failed", "Teams must differ by at most one player");
  }

  for (const team of ["a", "b"] as const) {
    const teamAssignments = assignments.filter((assignment) => assignment.team === team);
    for (const position of ["gk", "def", "mid", "fwd"] as const) {
      const ordinals = teamAssignments
        .filter((assignment) => assignment.slot.position === position)
        .map((assignment) => assignment.slot.ordinal)
        .sort((left, right) => left - right);
      if (ordinals.some((ordinal, index) => ordinal !== index + 1)) {
        throw new ApiError("validation_failed", "Lineup slot numbers must be contiguous");
      }
    }
  }
}

async function roster(tx: DbLike, matchId: string) {
  return tx
    .select({ player: matchPlayers, profile: profiles })
    .from(matchPlayers)
    .leftJoin(profiles, eq(profiles.userId, matchPlayers.userId))
    .where(eq(matchPlayers.matchId, matchId));
}

function lineupNotificationUserIds(
  rows: Awaited<ReturnType<typeof roster>>,
  assignments: readonly LineupAssignment[],
  actorId: string,
  firstRelease: boolean,
): string[] {
  const next = new Map(assignments.map((assignment) => [assignment.playerId, assignment]));
  return rows.flatMap((row) => {
    const userId = row.player.userId;
    if (!userId || userId === actorId || !countsAsConfirmed(row.player)) return [];
    if (firstRelease) return [userId];
    const assignment = next.get(row.player.id);
    if (!assignment) return [];
    const changed = row.player.team !== assignment.team ||
      row.player.lineupPosition !== assignment.slot.position ||
      row.player.lineupOrdinal !== assignment.slot.ordinal;
    return changed ? [userId] : [];
  });
}

async function storeAssignments(
  tx: DbLike,
  match: MatchRow,
  assignments: readonly LineupAssignment[],
  now: Date,
  generated: boolean,
  teamColours?: SaveLineupInput["teamColours"],
): Promise<number> {
  await tx.update(matchPlayers).set({
    team: null,
    lineupPosition: null,
    lineupOrdinal: null,
    updatedAt: now,
  }).where(eq(matchPlayers.matchId, match.id));

  for (const assignment of assignments) {
    const updated = await tx.update(matchPlayers).set({
      team: assignment.team,
      lineupPosition: assignment.slot.position,
      lineupOrdinal: assignment.slot.ordinal,
      updatedAt: now,
    }).where(and(
      eq(matchPlayers.matchId, match.id),
      eq(matchPlayers.id, assignment.playerId),
    )).returning({ id: matchPlayers.id });
    if (updated.length !== 1) {
      throw new ApiError("lineup_conflict", "The roster changed. Refresh before saving the lineup");
    }
  }

  const revision = match.lineupRevision + 1;
  await tx.update(matches).set({
    lineupRevision: revision,
    lineupGeneratedAt: match.lineupGeneratedAt ?? now,
    lineupUpdatedAt: now,
    ...(teamColours ? {
      teamAColour: teamColours.a,
      teamBColour: teamColours.b,
    } : {}),
    updatedAt: now,
  }).where(eq(matches.id, match.id));
  await recordEvent(tx, {
    kind: generated ? "lineup.generated" : "lineup.updated",
    matchId: match.id,
    payload: { revision },
  });
  return revision;
}

/**
 * Fulfil an automatic team choice inside the transaction that locks the match.
 *
 * Keeping this on the caller's transaction is deliberate: `auto` promises that a locked
 * match has a balanced lineup. Committing the lock first and generating afterwards would
 * create a visible locked-without-lineup state and could leave it permanent on failure.
 */
export async function generateAutomaticLineupOnLock(
  tx: DbLike,
  matchId: string,
  now: Date,
): Promise<number | null> {
  const match = await lockedMatch(tx, matchId);
  if (match.teamMode !== "auto") return null;

  const rows = await roster(tx, match.id);
  const eligible = rows.filter((row) => countsAsConfirmed(row.player));
  const assignments = balanceLineup(eligible.map((row) => ({
    playerId: row.player.id,
    rating: row.profile?.rating ?? null,
    positions: row.profile?.positions ?? [],
  })));
  assertCompleteAssignments(eligible.map((row) => row.player.id), assignments);
  return storeAssignments(tx, match, assignments, now, true);
}

/**
 * Keep an already-started automatic lineup useful while confirmations are still moving.
 * The host starts the first proposal. Lock is the finalisation boundary, after which the
 * existing stale prompt leaves roster changes to a human instead of silently moving teams.
 */
export async function refreshProvisionalAutomaticLineup(
  tx: DbLike,
  matchId: string,
  now: Date,
): Promise<number | null> {
  const match = await lockedMatch(tx, matchId);
  if (
    match.lineupGeneratedAt === null ||
    match.lockedAt !== null ||
    match.cancelledAt !== null ||
    isPastScheduledEnd(now, match.kickoffAt, match.durationMin)
  ) return null;

  const lineupEvents = await tx.select({ kind: events.kind, payload: events.payload })
    .from(events)
    .where(and(
      eq(events.matchId, matchId),
      inArray(events.kind, ["lineup.generated", "lineup.updated"]),
    ));
  const currentEvent = lineupEvents.find((event) =>
    (event.payload as { revision?: unknown } | null)?.revision === match.lineupRevision);
  // A manual edit deliberately ends automatic movement for this provisional revision.
  if (currentEvent?.kind !== "lineup.generated") return null;

  const rows = await roster(tx, match.id);
  const eligible = rows.filter((row) => countsAsConfirmed(row.player));
  const assignedIds = rows.flatMap((row) =>
    row.player.team && row.player.lineupPosition && row.player.lineupOrdinal !== null
      ? [row.player.id]
      : []);
  if (!lineupRosterIsStale(eligible.map((row) => row.player.id), assignedIds)) return null;

  const assignments = balanceLineup(eligible.map((row) => ({
    playerId: row.player.id,
    rating: row.profile?.rating ?? null,
    positions: row.profile?.positions ?? [],
  })));
  assertCompleteAssignments(eligible.map((row) => row.player.id), assignments);
  return storeAssignments(tx, match, assignments, now, true);
}

async function lockedMatch(tx: DbLike, matchId: string): Promise<MatchRow> {
  const [match] = await tx.select().from(matches).where(eq(matches.id, matchId)).for("update");
  if (!match) throw new ApiError("not_found", "Match not found");
  return match;
}

export async function generateLineup(
  db: Db,
  args: { matchId: string; hostId: string; input: GenerateLineupInput; now?: Date },
  sender: ApnsSender | null = bestEffortApnsSender(),
): Promise<number> {
  const outcome = await db.transaction(async (tx) => {
    const now = args.now ?? new Date();
    const match = await lockedMatch(tx, args.matchId);
    await assertWriteAllowed(tx, match, args.hostId, now);
    if (match.lineupRevision !== args.input.expectedRevision) {
      throw new ApiError("lineup_conflict", "The lineup changed. Refresh before generating");
    }
    const rows = await roster(tx, match.id);
    const eligible = rows.filter((row) => countsAsConfirmed(row.player));
    const assignments = balanceLineup(eligible.map((row) => ({
      playerId: row.player.id,
      rating: row.profile?.rating ?? null,
      positions: row.profile?.positions ?? [],
    })));
    assertCompleteAssignments(eligible.map((row) => row.player.id), assignments);
    const firstRelease = match.lineupGeneratedAt === null;
    const userIds = lineupNotificationUserIds(rows, assignments, args.hostId, firstRelease);
    const revision = await storeAssignments(tx, match, assignments, now, true);
    return { revision, firstRelease, userIds, isFinal: match.lockedAt !== null };
  });
  if (outcome.isFinal) {
    await notifyLineupReleased(db, sender, args.matchId, outcome.userIds, !outcome.firstRelease);
  }
  return outcome.revision;
}

export async function saveLineup(
  db: Db,
  args: { matchId: string; hostId: string; input: SaveLineupInput; now?: Date },
  sender: ApnsSender | null = bestEffortApnsSender(),
): Promise<number> {
  const outcome = await db.transaction(async (tx) => {
    const now = args.now ?? new Date();
    const match = await lockedMatch(tx, args.matchId);
    await assertWriteAllowed(tx, match, args.hostId, now);
    if (match.lineupRevision !== args.input.expectedRevision) {
      throw new ApiError("lineup_conflict", "The lineup changed. Refresh before saving");
    }
    const rows = await roster(tx, match.id);
    const eligibleIds = rows.filter((row) => countsAsConfirmed(row.player)).map((row) => row.player.id);
    assertCompleteAssignments(eligibleIds, args.input.assignments);
    const firstRelease = match.lineupGeneratedAt === null;
    const userIds = lineupNotificationUserIds(rows, args.input.assignments, args.hostId, firstRelease);
    const revision = await storeAssignments(
      tx,
      match,
      args.input.assignments,
      now,
      false,
      args.input.teamColours,
    );
    return { revision, firstRelease, userIds, isFinal: match.lockedAt !== null };
  });
  if (outcome.isFinal) {
    await notifyLineupReleased(db, sender, args.matchId, outcome.userIds, !outcome.firstRelease);
  }
  return outcome.revision;
}
