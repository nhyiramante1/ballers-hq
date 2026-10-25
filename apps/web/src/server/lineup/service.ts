import { lineupEligible } from "@campus-ball/shared/arrivals";
import { and, eq, inArray } from "drizzle-orm";
import { events, matchPlayers, matches, profiles, type Db } from "@campus-ball/db";
import type { GenerateLineupInput, LineupAssignment, SaveLineupInput, GenerateSideLineupInput, SaveSideLineupInput, UpdateSideSharingInput } from "@campus-ball/shared";
import { lineupContext } from "./context";
import { loadRecruiting } from '../profile/recruiting';
import { extendManualLineup, fillLineupFormation, lineupChangeNotificationUserIds, lineupRosterIsStale } from "@campus-ball/shared/lineup";
import { countsAsConfirmed, controllerLineupClosesAt, isPastScheduledEnd } from "@campus-ball/shared/match-rules";

import { ApiError } from "../errors";
import { assertMatchSquadsAvailable, recordEvent, type DbLike } from "../match/repository";
import type { ApnsSender } from "../push/apns";
import { notifyLineupChangedInPlay, notifyLineupReleased } from "../push/match-events";
import { bestEffortApnsSender } from "../push/runtime";
import { loadSquadMatchAuthority } from "../match/authority";

type MatchRow = typeof matches.$inferSelect;

async function assertWriteAllowed(tx: DbLike, match: MatchRow, actorId: string, now: Date, sideSquadId?: string): Promise<void> {
  await assertMatchSquadsAvailable(tx, match);
  const authority = await loadSquadMatchAuthority(tx, match, actorId, now);
  if (match.homeMinPlayers !== null) {
    if (sideSquadId === undefined) throw new ApiError("forbidden", "Use the updated side-owned lineup editor");
    await lineupContext(tx, match, actorId, "write", sideSquadId, now);
  } else if (sideSquadId !== undefined) {
    throw new ApiError("forbidden", "This match uses the legacy lineup editor");
  }
  if (!authority.canManageRoster) {
    throw new ApiError("forbidden", "Only a match controller can change the lineup");
  }
  if (match.cancelledAt !== null) {
    throw new ApiError("match_cancelled", "This match was cancelled");
  }
  if (match.awaySquadId !== null && match.awaySquadAcceptedAt === null && sideSquadId !== match.squadId) {
    throw new ApiError("rsvp_closed", "The opponent must accept before setting a squad lineup");
  }
  const closes = controllerLineupClosesAt(match);
  if (!closes || now >= closes) {
    throw new ApiError("rsvp_closed", "The lineup is closed after ratings reveal");
  }
}

function assertCompleteAssignments(
  eligiblePlayerIds: readonly string[],
  assignments: readonly LineupAssignment[],
  fixedTeams: ReadonlyMap<string, "a" | "b"> | null = null,
  balanced = true,
): void {
  const eligible = new Set(eligiblePlayerIds);
  const players = new Set<string>();
  const slots = new Set<string>();
  for (const assignment of assignments) {
    if (!eligible.has(assignment.playerId)) {
      throw new ApiError("lineup_conflict", "Only lineup-eligible roster players may hold a lineup slot");
    }
    if (players.has(assignment.playerId)) {
      throw new ApiError("validation_failed", "A player may appear only once");
    }
    players.add(assignment.playerId);
    if (fixedTeams !== null && fixedTeams.get(assignment.playerId) !== assignment.team) {
      throw new ApiError("lineup_conflict", "A squad player cannot be moved to the opposing side");
    }
    const slot = `${assignment.team}:${assignment.slot.position}:${assignment.slot.ordinal}`;
    if (slots.has(slot)) {
      throw new ApiError("validation_failed", "A lineup slot may be used only once");
    }
    slots.add(slot);
  }

  if (fixedTeams === null && balanced) {
    const teamSizes = (["a", "b"] as const).map((team) =>
      assignments.filter((assignment) => assignment.team === team).length);
    if (Math.abs((teamSizes[0] ?? 0) - (teamSizes[1] ?? 0)) > 1) {
      throw new ApiError("validation_failed", "Teams must differ by at most one player");
    }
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
  const rows = await tx
    .select({ player: matchPlayers, profile: profiles })
    .from(matchPlayers)
    .leftJoin(profiles, eq(profiles.userId, matchPlayers.userId))
    .where(eq(matchPlayers.matchId, matchId));
  const recruiting = await loadRecruiting(tx, rows.flatMap(row => row.player.userId ? [row.player.userId] : []));
  return rows.map(row => ({ ...row, profile: row.profile ? { ...row.profile,
    rating: recruiting.get(row.profile.userId)?.rating ?? row.profile.rating } : null }));
}

type RosterRows = Awaited<ReturnType<typeof roster>>;

function fixedSquadTeams(
  match: MatchRow,
  rows: RosterRows,
): Map<string, "a" | "b"> | null {
  if (match.awaySquadId === null) {
    // A typed opponent has no roster or lineup. Every confirmed home-match player is one side;
    // only an ordinary in-squad match may split this roster into two teams.
    return match.opponentName === null ? null
      : new Map(rows.filter((entry) => lineupEligible(entry.player))
        .map((entry) => [entry.player.id, "a" as const]));
  }
  const teams = new Map<string, "a" | "b">();
  for (const row of rows.filter((entry) => lineupEligible(entry.player))) {
    if (row.player.squadId === match.squadId) teams.set(row.player.id, "a");
    else if (row.player.squadId === match.awaySquadId) teams.set(row.player.id, "b");
    else throw new ApiError("lineup_conflict", "A squad roster player has no valid persisted side");
  }
  return teams;
}

function generatedAssignments(match: MatchRow, eligible: RosterRows): {
  assignments: LineupAssignment[];
  fixedTeams: Map<string, "a" | "b"> | null;
} {
  const candidates = eligible.filter(row => countsAsConfirmed(row.player)).map((row) => ({
    playerId: row.player.id,
    rating: row.profile?.rating ?? null,
    positions: row.profile?.positions ?? (row.player.guestPreferredPosition ? [row.player.guestPreferredPosition] : []),
    confirmedAt: row.player.rsvpAt.toISOString(),
  }));
  const fixedTeams = fixedSquadTeams(match, eligible);
  const formation = null;
  // A typed off-app opponent is one side on this app: it grows with the roster like an ordinary match.
  const assignments = fillLineupFormation(candidates, formation, fixedTeams, match.maxPlayers,
    match.awaySquadId === null && match.opponentName !== null,
    match.awaySquadId !== null);
  return { assignments, fixedTeams };
}

function lineupNotificationUserIds(
  rows: Awaited<ReturnType<typeof roster>>,
  assignments: readonly LineupAssignment[],
  actorId: string,
  wholeSide: boolean,
): string[] {
  return lineupChangeNotificationUserIds(rows.filter((row) => lineupEligible(row.player)).map((row) => ({
    playerId: row.player.id,
    userId: row.player.userId,
    team: row.player.team,
    slot: row.player.lineupPosition && row.player.lineupOrdinal !== null
      ? { position: row.player.lineupPosition, ordinal: row.player.lineupOrdinal }
      : null,
  })), assignments, actorId, wholeSide);
}

type LineupNotificationKind = "released" | "updated" | "changed_in_play" | null;

function sideFirstRelease(match: MatchRow, sideSquadId?: string): boolean {
  if (sideSquadId === undefined || match.homeMinPlayers === null) return match.lineupGeneratedAt === null;
  return sideSquadId === match.squadId
    ? match.homeLineupSource === null
    : match.awayLineupSource === null;
}

function lineupNotificationKind(
  match: MatchRow,
  now: Date,
  firstRelease: boolean,
  userIds: readonly string[],
): LineupNotificationKind {
  // A historical correction must not summon people back to their playing positions.
  if (isPastScheduledEnd(now, match.kickoffAt, match.durationMin, match.endedAt)) return null;
  if (userIds.length === 0) return null;
  if (now >= match.kickoffAt) return "changed_in_play";
  if (match.lockedAt === null) return null;
  return firstRelease ? "released" : "updated";
}

async function sendLineupNotification(
  db: Db,
  sender: ApnsSender | null,
  matchId: string,
  kind: LineupNotificationKind,
  userIds: readonly string[],
): Promise<void> {
  if (kind === "changed_in_play") {
    await notifyLineupChangedInPlay(db, sender, matchId, userIds);
  } else if (kind !== null) {
    await notifyLineupReleased(db, sender, matchId, userIds, kind === "updated");
  }
}

async function storeAssignments(
  tx: DbLike,
  match: MatchRow,
  assignments: readonly LineupAssignment[],
  now: Date,
  generated: boolean,
  teamColours?: SaveLineupInput["teamColours"],
  sideSquadId?: string,
  preserveUnstartedSources = false,
  actorId?: string,
  automaticState?: { manualTeams: readonly ("a" | "b")[]; playerIds?: readonly string[]; benchPlayerIds: readonly string[] },
): Promise<number> {
  const scope = automaticState?.playerIds ? and(eq(matchPlayers.matchId, match.id), inArray(matchPlayers.id, [...automaticState.playerIds]))
    : sideSquadId === undefined ? eq(matchPlayers.matchId, match.id)
    : and(eq(matchPlayers.matchId, match.id), eq(matchPlayers.squadId, sideSquadId));
  await tx.update(matchPlayers).set({
    team: null,
    lineupPosition: null,
    lineupOrdinal: null,
    updatedAt: now,
  }).where(scope);

  for (const assignment of assignments) {
    if (automaticState?.playerIds && !automaticState.playerIds.includes(assignment.playerId)) continue;
    const updated = await tx.update(matchPlayers).set({
      team: assignment.team,
      lineupPosition: assignment.slot.position,
      lineupOrdinal: assignment.slot.ordinal,
      updatedAt: now,
    }).where(and(
      scope,
      eq(matchPlayers.id, assignment.playerId),
    )).returning({ id: matchPlayers.id });
    if (updated.length !== 1) {
      throw new ApiError("lineup_conflict", "The roster changed. Refresh before saving the lineup");
    }
  }

  const sideSource = (team: "a" | "b") => {
    const current = team === "a" ? match.homeLineupSource : match.awayLineupSource;
    if (automaticState) {
      if (automaticState.manualTeams.includes(team)) return "manual" as const;
      return preserveUnstartedSources ? current : "generated" as const;
    }
    const otherSquad = team === "a" ? match.awaySquadId : match.squadId;
    if (sideSquadId !== undefined && sideSquadId === otherSquad) return current;
    return generated ? "generated" as const : "manual" as const;
  };
  const revision = match.lineupRevision + 1;
  await tx.update(matches).set({
    lineupRevision: revision,
    lineupGeneratedAt: match.lineupGeneratedAt ?? now,
    lineupUpdatedAt: now,
    ...(match.homeMinPlayers !== null ? {
      homeLineupSource: sideSource("a"),
      awayLineupSource: sideSource("b"),
    } : {}),
    ...(teamColours ? {
      teamAColour: teamColours.a,
      teamBColour: teamColours.b,
    } : {}),
    updatedAt: now,
  }).where(eq(matches.id, match.id));
  const storedPlayers = await tx.select().from(matchPlayers).where(eq(matchPlayers.matchId, match.id));
  const benchPlayerIds = storedPlayers
    .filter((player) => (sideSquadId === undefined || player.squadId === sideSquadId) &&
      lineupEligible(player) && (countsAsConfirmed(player)
        || (!generated && !automaticState) || automaticState?.benchPlayerIds.includes(player.id)) && player.team === null &&
      player.lineupPosition === null && player.lineupOrdinal === null)
    .map((player) => player.id);
  await recordEvent(tx, {
    kind: generated ? "lineup.generated" : "lineup.updated",
    matchId: match.id,
    userId: actorId,
    createdAt: now,
    payload: {
      revision,
      ...(automaticState ? { manualTeams: automaticState.manualTeams } : {}),
      ...(actorId && isPastScheduledEnd(now, match.kickoffAt, match.durationMin, match.endedAt)
        ? { afterFullTime: true } : {}),
      ...(benchPlayerIds.length > 0
        ? { benchPlayerIds }
        : {}),
      ...(sideSquadId ? { sideSquadId } : {}),
    },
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
  if (match.awaySquadId === null && match.teamMode !== "auto") return null;

  return refreshProvisionalAutomaticLineup(tx, matchId, now, true);
}

/** A roster refresh and lock finalisation share the same ownership-aware placement path. */
export async function refreshProvisionalAutomaticLineup(
  tx: DbLike,
  matchId: string,
  now: Date,
  onLock = false,
  allowAfterFullTime = false,
): Promise<number | null> {
  const match = await lockedMatch(tx, matchId);
  if (match.cancelledAt !== null || (!allowAfterFullTime && isPastScheduledEnd(now, match.kickoffAt, match.durationMin, match.endedAt))) return null;
  const first = match.lineupGeneratedAt === null;
  if (first && !onLock && (match.awaySquadId !== null || match.teamMode !== 'auto')) return null;
  const history = await tx.select({kind:events.kind,payload:events.payload}).from(events)
    .where(and(eq(events.matchId,matchId),inArray(events.kind,['lineup.generated','lineup.updated'])));
  const revision = (event: typeof history[number]) => Number((event.payload as {revision?:number}|null)?.revision ?? -1);
  history.sort((a,b)=>revision(b)-revision(a));
  const current = history.find(event=>revision(event)===match.lineupRevision);
  const rows = await roster(tx,matchId), eligible = rows.filter(row=>lineupEligible(row.player));
  const canonical: LineupAssignment[] = rows.flatMap(({player})=>player.team && player.lineupPosition && player.lineupOrdinal !== null
    ? [{playerId:player.id,team:player.team,slot:{position:player.lineupPosition,ordinal:player.lineupOrdinal}}] : []);
  const fixedTeams = fixedSquadTeams(match,eligible);
  const manualTeams = new Set<'a'|'b'>();
  const changedTeams = new Set<'a'|'b'>();
  // Only saved bench choices are remembered. Merely waiting for arrival is not a bench choice.
  const knownBench = new Set<string>();
  const automaticEligible = eligible.filter(({player}) => countsAsConfirmed(player)
    || (player.team !== null && player.lineupPosition !== null && player.lineupOrdinal !== null));
  const currentBench = (current?.payload as {benchPlayerIds?:string[]}|null)?.benchPlayerIds ?? [];
  for (const team of ['a','b'] as const) {
    const squadId = team==='a' ? match.squadId : match.awaySquadId;
    const event = history.find(row=>{
      const scope=(row.payload as {sideSquadId?:string}|null)?.sideSquadId;
      return !scope || scope===squadId;
    });
    const state = match.homeMinPlayers === null ? undefined : team==='a' ? match.homeLineupSource : match.awayLineupSource;
    const remembered = (event?.payload as {manualTeams?:string[]}|null)?.manualTeams;
    const manual = state==='manual' || (remembered ? remembered.includes(team) : event?.kind==='lineup.updated');
    if(manual) manualTeams.add(team);
    if (fixedTeams && match.homeMinPlayers !== null && state===null && !manual && !onLock) continue;
    const sideEligible = automaticEligible.filter(row=>!fixedTeams || fixedTeams.get(row.player.id)===team);
    const sideAssigned = canonical.filter(row=>!fixedTeams || row.team===team);
    // Side-owned saves only describe that side's bench. Use its latest event when needed.
    const bench = [...new Set([...currentBench,...((event?.payload as {benchPlayerIds?:string[]}|null)?.benchPlayerIds ?? [])])];
    for (const id of bench) knownBench.add(id);
    const ids = new Set(sideEligible.map(row=>row.player.id));
    if(first || (onLock && state===null && !manual) || lineupRosterIsStale(ids,sideAssigned.map(row=>row.playerId),bench.filter(id=>ids.has(id)))) changedTeams.add(team);
  }
  if (!changedTeams.size) return null;
  const generated = [...changedTeams].some(team=>!manualTeams.has(team))
    ? generatedAssignments(match,eligible).assignments : [];
  const preserved = extendManualLineup(automaticEligible.map(row=>({playerId:row.player.id,rating:row.profile?.rating ?? null,
    positions:row.profile?.positions ?? (row.player.guestPreferredPosition ? [row.player.guestPreferredPosition] : []),
    confirmedAt:row.player.rsvpAt.toISOString()})),canonical,fixedTeams,match.maxPlayers,match.awaySquadId!==null,[...knownBench]);
  const assignments = (['a','b'] as const).flatMap(team=>
    (changedTeams.has(team) ? manualTeams.has(team) ? preserved : generated : canonical).filter(row=>row.team===team));
  // A manual removal can leave a gap in a positional row. Surviving slot numbers stay intact.
  const playerIds = fixedTeams ? rows.filter(row=>{
    const team=match.awaySquadId !== null && row.player.squadId===match.awaySquadId ? 'b' : 'a';
    return changedTeams.has(team);
  }).map(row=>row.player.id) : undefined;
  return storeAssignments(tx,match,assignments,now,manualTeams.size===0,undefined,undefined,!onLock,undefined,
    {manualTeams:[...manualTeams],playerIds,benchPlayerIds:[...knownBench]});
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
    const match = await lockedMatch(tx, args.matchId);
    const now = args.now ?? new Date();
    const sideSquadId = match.homeMinPlayers === null
      ? undefined
      : (await lineupContext(tx, match, args.hostId, "write", undefined, now)).viewerSquadId ?? undefined;
    if (match.homeMinPlayers !== null && sideSquadId === undefined) {
      throw new ApiError("forbidden", "Choose the squad side you represent");
    }
    await assertWriteAllowed(tx, match, args.hostId, now, sideSquadId);
    if (match.lineupRevision !== args.input.expectedRevision) {
      throw new ApiError("lineup_conflict", "The lineup changed. Refresh before generating");
    }
    const allRows = await roster(tx, match.id);
    const rows = sideSquadId === undefined
      ? allRows
      : allRows.filter((row) => row.player.squadId === sideSquadId);
    const eligible = rows.filter((row) => lineupEligible(row.player));
    const { assignments, fixedTeams } = generatedAssignments(match, eligible);
    assertCompleteAssignments(eligible.map((row) => row.player.id), assignments, fixedTeams);
    const firstRelease = sideFirstRelease(match, sideSquadId);
    const inPlay = now >= match.kickoffAt;
    const userIds = lineupNotificationUserIds(rows, assignments, args.hostId, firstRelease || inPlay);
    const revision = await storeAssignments(tx, match, assignments, now, true, undefined, sideSquadId, false, args.hostId);
    return { revision, userIds, notification: lineupNotificationKind(match, now, firstRelease, userIds) };
  });
  await sendLineupNotification(db, sender, args.matchId, outcome.notification, outcome.userIds);
  return outcome.revision;
}

export async function saveLineup(
  db: Db,
  args: { matchId: string; hostId: string; input: SaveLineupInput; now?: Date },
  sender: ApnsSender | null = bestEffortApnsSender(),
): Promise<number> {
  const outcome = await db.transaction(async (tx) => {
    const match = await lockedMatch(tx, args.matchId);
    const now = args.now ?? new Date();
    const sideSquadId = match.homeMinPlayers === null ? undefined
      : (await lineupContext(tx, match, args.hostId, "write", undefined, now)).viewerSquadId ?? undefined;
    if (match.homeMinPlayers !== null && sideSquadId === undefined) {
      throw new ApiError("forbidden", "Choose the squad side you represent");
    }
    await assertWriteAllowed(tx, match, args.hostId, now, sideSquadId);
    if (match.lineupRevision !== args.input.expectedRevision) {
      throw new ApiError("lineup_conflict", "The lineup changed. Refresh before saving");
    }
    const rows = await roster(tx, match.id);
    const eligible = rows.filter((row) => lineupEligible(row.player));
    const eligibleIds = eligible.map((row) => row.player.id);
    // **Uneven sides — owner, 2026-10-19.** Balance is a planning rule. Once the game has kicked off,
    // a controller is recording who actually played on each side, and a 5 v 3 that happened must save.
    assertCompleteAssignments(eligibleIds, args.input.assignments, fixedSquadTeams(match, eligible), now < match.kickoffAt);
    // Frozen clients send only their own side, while older payloads can include
    // visible opposing rows. Omitted opposing rows are unchanged; supplied
    // opposing assignments and colour are compare-only.
    const assignments = sideSquadId === undefined ? args.input.assignments
      : args.input.assignments.filter((assignment) =>
          eligible.some((row) => row.player.id === assignment.playerId && row.player.squadId === sideSquadId));
    const ownedRows = sideSquadId === undefined ? rows : rows.filter((row) => row.player.squadId === sideSquadId);
    if (sideSquadId !== undefined) {
      for (const row of eligible.filter((entry) => entry.player.squadId !== sideSquadId)) {
        const proposed = args.input.assignments.find((assignment) => assignment.playerId === row.player.id);
        const assigned = row.player.team !== null && row.player.lineupPosition !== null &&
          row.player.lineupOrdinal !== null;
        if (proposed !== undefined && (!assigned ||
          proposed.team !== row.player.team || proposed.slot.position !== row.player.lineupPosition ||
          proposed.slot.ordinal !== row.player.lineupOrdinal)) {
          throw new ApiError("lineup_conflict", "The opposing lineup changed. Refresh before saving");
        }
      }
      if (args.input.teamColours &&
        (sideSquadId === match.squadId ? args.input.teamColours.b !== match.teamBColour
          : args.input.teamColours.a !== match.teamAColour)) {
        throw new ApiError("lineup_conflict", "The opposing team colour changed. Refresh before saving");
      }
    }
    const firstRelease = sideFirstRelease(match, sideSquadId);
    const inPlay = now >= match.kickoffAt;
    const userIds = lineupNotificationUserIds(ownedRows, assignments, args.hostId, firstRelease || inPlay);
    const revision = await storeAssignments(
      tx,
      match,
      assignments,
      now,
      false,
      args.input.teamColours,
      sideSquadId,
      false,
      args.hostId,
    );
    return { revision, userIds, notification: lineupNotificationKind(match, now, firstRelease, userIds) };
  });
  await sendLineupNotification(db, sender, args.matchId, outcome.notification, outcome.userIds);
  return outcome.revision;
}

/** Dedicated writers validate only the represented side. Opposing slots are neither
 * required as input nor disclosed through a validation error or the write scope. */
async function writeSideLineup(db: Db, args: {
  matchId: string; actorId: string; input: GenerateSideLineupInput | SaveSideLineupInput; now?: Date;
}, generated: boolean, sender: ApnsSender | null): Promise<number> {
  const outcome = await db.transaction(async tx => {
    const match = await lockedMatch(tx, args.matchId);
    const now = args.now ?? new Date();
    const side = args.input.sideSquadId;
    await assertWriteAllowed(tx, match, args.actorId, now, side);
    if (match.lineupRevision !== args.input.expectedRevision ||
      match.squadSettingsRevision !== args.input.expectedSettingsRevision) {
      throw new ApiError("lineup_conflict", "The lineup or sharing changed. Refresh before saving");
    }
    const rows = (await roster(tx, match.id)).filter(row => row.player.squadId === side);
    const eligible = rows.filter(row => lineupEligible(row.player));
    const calculated = generatedAssignments(match, eligible);
    const assignments = "assignments" in args.input ? args.input.assignments : calculated.assignments;
    assertCompleteAssignments(eligible.map(row => row.player.id), assignments, calculated.fixedTeams);
    const firstRelease = sideFirstRelease(match, side);
    const inPlay = now >= match.kickoffAt;
    const userIds = lineupNotificationUserIds(rows, assignments, args.actorId, firstRelease || inPlay);
    const revision = await storeAssignments(tx, match, assignments, now, generated, undefined, side, false, args.actorId);
    return { revision, userIds, notification: lineupNotificationKind(match, now, firstRelease, userIds) };
  });
  await sendLineupNotification(db, sender, args.matchId, outcome.notification, outcome.userIds);
  return outcome.revision;
}

export async function generateSideLineup(db: Db, args: {
  matchId: string; actorId: string; input: GenerateSideLineupInput; now?: Date;
}, sender: ApnsSender | null = bestEffortApnsSender()) {
  return writeSideLineup(db, args, true, sender);
}

export async function saveSideLineup(db: Db, args: {
  matchId: string; actorId: string; input: SaveSideLineupInput; now?: Date;
}, sender: ApnsSender | null = bestEffortApnsSender()) {
  return writeSideLineup(db, args, false, sender);
}

export async function updateSideSharing(db: Db, args: {
  matchId: string; actorId: string; input: UpdateSideSharingInput; now?: Date;
}): Promise<number> {
  return db.transaction(async tx => {
    const match = await lockedMatch(tx, args.matchId);
    const now = args.now ?? new Date();
    await assertMatchSquadsAvailable(tx, match);
    if (match.homeMinPlayers === null) throw new ApiError("forbidden", "This match uses legacy shared lineups");
    await lineupContext(tx, match, args.actorId, "write", args.input.sideSquadId, now);
    if (match.cancelledAt) throw new ApiError("match_cancelled", "This match was cancelled");
    if (isPastScheduledEnd(now, match.kickoffAt, match.durationMin, match.endedAt)) {
      throw new ApiError("rsvp_closed", "Sharing closes when the match ends");
    }
    if (match.squadSettingsRevision !== args.input.expectedSettingsRevision) {
      throw new ApiError("lineup_conflict", "Sharing changed. Refresh before saving");
    }
    const home = args.input.sideSquadId === match.squadId;
    const value = args.input.shareLineupWithOpponent;
    if ((home ? match.homeSharesLineup : match.awaySharesLineup) === value) return match.squadSettingsRevision;
    const revision = match.squadSettingsRevision + 1;
    await tx.update(matches).set({
      ...(home ? { homeSharesLineup: value } : { awaySharesLineup: value }),
      squadSettingsRevision: revision, updatedAt: now,
    }).where(eq(matches.id, match.id));
    await recordEvent(tx, { kind: "lineup.sharing_changed", matchId: match.id, userId: args.actorId,
      payload: { sideSquadId: args.input.sideSquadId, shareLineupWithOpponent: value, revision } });
    return revision;
  });
}
