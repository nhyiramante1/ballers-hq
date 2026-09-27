import { and, asc, eq, gt, inArray, isNull, or } from "drizzle-orm";
import {
  competitionEntries, competitions, matches, squadMembers, squads, venues, type Db,
} from "@campus-ball/db";
import type {
  Competition, CompetitionDetail, CompetitionEntry, CompetitionFixture,
  CompetitionTiebreakInput, CreateCompetitionInput, RespondCompetitionEntryInput,
  ScheduleCompetitionRoundInput,
} from "@campus-ball/shared";
import { knockoutBracket, leagueTable, roundRobin } from "@campus-ball/shared/competition";
import { isCountedSquadResult } from "@campus-ball/shared/squad-results";

import { ApiError } from "../errors";
import { acceptableName } from "../moderation/name-filter";
import { loadOrganizerFixtureSquads } from "../match/organizer-fixture";
import type { DbLike } from "../match/repository";
import { assertCreateTiming, createMatchService, projectMatchResult } from "../match/service";

async function requireSquadController(tx: DbLike, squadId: string, userId: string): Promise<void> {
  const [membership] = await tx.select({ role: squadMembers.role })
    .from(squadMembers).innerJoin(squads, eq(squads.id, squadMembers.squadId))
    .where(and(eq(squadMembers.squadId, squadId), eq(squadMembers.userId, userId),
      inArray(squadMembers.role, ["owner", "manager"]),
      isNull(squads.archivedAt), isNull(squads.suspendedAt)));
  if (!membership) throw new ApiError("forbidden", "A squad owner or manager must do that");
}

function entryStatus(row: typeof competitionEntries.$inferSelect): CompetitionEntry["status"] {
  return row.acceptedAt !== null ? "accepted" : row.declinedAt !== null ? "declined" : "invited";
}

function countedFixture(row: typeof matches.$inferSelect, now: Date): boolean {
  return isCountedSquadResult({
    homeSquadId: row.squadId, awaySquadId: row.awaySquadId, opponentName: row.opponentName,
    accepted: row.awaySquadAcceptedAt !== null && row.awaySquadDeclinedAt === null &&
      (row.organizerUserId === null || (row.homeSquadAcceptedAt !== null && row.homeSquadDeclinedAt === null)),
    cancelled: row.cancelledAt !== null,
    scheduledEnd: new Date(row.kickoffAt.getTime() + row.durationMin * 60_000),
    outcome: row.resultOutcome, forfeitedSide: row.resultForfeitedSide,
    challengeClosesAt: row.resultChallengeClosesAt, disputedAt: row.resultDisputedAt,
    disputedBySquadId: row.resultDisputedBySquadId,
  }, now);
}

function publicStatus(row: typeof competitions.$inferSelect, fixtures: readonly CompetitionFixture[],
  acceptedCount: number, now: Date): Competition["status"] {
  if (row.finishedAt !== null) return "finished";
  if (fixtures.length === 0) return "inviting";
  if (row.format === "league") {
    const expected = acceptedCount * (acceptedCount - 1) / 2;
    if (fixtures.length === expected && fixtures.every(fixture => fixture.counted)) return "finished";
  } else {
    const highestRound = Math.max(...fixtures.map(fixture => fixture.round));
    const last = fixtures.filter(fixture => fixture.round === highestRound);
    const finalRound = Math.ceil(Math.log2(acceptedCount));
    if (highestRound === finalRound && last.length === 1 && last[0]?.counted &&
        (last[0].result?.outcome !== "draw" || last[0].tiebreakWinnerSquadId !== null)) return "finished";
  }
  return fixtures.some(fixture => new Date(fixture.kickoffAt) <= now) ? "in_play" : "scheduled";
}

export function createCompetitionService(db: Db) {
  async function load(id: string, viewerId?: string, now = new Date()): Promise<CompetitionDetail> {
    const [row] = await db.select().from(competitions).where(eq(competitions.id, id));
    if (!row) throw new ApiError("not_found", "Competition not found");
    const entryRows = await db.select({ entry: competitionEntries, squadName: squads.name })
      .from(competitionEntries).innerJoin(squads, eq(squads.id, competitionEntries.squadId))
      .where(eq(competitionEntries.competitionId, id)).orderBy(asc(competitionEntries.seed));
    if (viewerId !== undefined && row.organizerUserId !== viewerId) {
      const visibleSquadIds = entryRows.filter(({ entry }) => entry.declinedAt === null).map(({ entry }) => entry.squadId);
      const [membership] = visibleSquadIds.length === 0 ? [] : await db.select({ id: squadMembers.id })
        .from(squadMembers).where(and(eq(squadMembers.userId, viewerId),
          inArray(squadMembers.squadId, visibleSquadIds))).limit(1);
      if (!membership) throw new ApiError("not_found", "Competition not found");
    }
    const matchRows = await db.select({ match: matches, venueName: venues.name })
      .from(matches).innerJoin(venues, eq(venues.id, matches.venueId))
      .where(eq(matches.competitionId, id)).orderBy(asc(matches.competitionRound), asc(matches.kickoffAt));
    const fixtures: CompetitionFixture[] = matchRows.map(({ match, venueName }) => ({
      matchId: match.id, slug: match.slug, round: match.competitionRound ?? 0,
      homeSquadId: match.squadId, awaySquadId: match.awaySquadId ?? "",
      kickoffAt: match.kickoffAt.toISOString(), venueName,
      result: projectMatchResult(match, now), counted: countedFixture(match, now),
      tiebreakWinnerSquadId: match.tiebreakWinnerSquadId,
    }));
    const entries: CompetitionEntry[] = entryRows.map(({ entry, squadName }) => ({
      squadId: entry.squadId, squadName, seed: entry.seed ?? 0, status: entryStatus(entry),
    }));
    const competition: Competition = {
      id: row.id, name: row.name, format: row.format,
      status: publicStatus(row, fixtures,
        entries.filter(entry => entry.status === "accepted").length, now), entries,
    };
    return { competition, fixtures,
      viewer: { isOrganizer: viewerId !== undefined && row.organizerUserId === viewerId },
      ...(row.format === "league"
      ? { table: leagueTable(entries, fixtures) }
      : { bracket: entries.filter(entry => entry.status === "accepted").length >= 4
        ? knockoutBracket(entries, fixtures) : [] }) };
  }

  async function list(viewerId: string, now = new Date()): Promise<Competition[]> {
    const ids = await db.selectDistinct({ id: competitions.id, createdAt: competitions.createdAt }).from(competitions)
      .leftJoin(competitionEntries, eq(competitionEntries.competitionId, competitions.id))
      .leftJoin(squadMembers, eq(squadMembers.squadId, competitionEntries.squadId))
      .where(or(eq(competitions.organizerUserId, viewerId),
        and(eq(squadMembers.userId, viewerId), isNull(competitionEntries.declinedAt))))
      .orderBy(asc(competitions.createdAt));
    return Promise.all(ids.map(async ({ id }) => (await load(id, viewerId, now)).competition));
  }

  async function create(input: CreateCompetitionInput, organizerUserId: string) {
    const name = acceptableName(input.name, "Competition name");
    if (name.length < 2 || name.length > 60) throw new ApiError("validation_failed", "Competition name must be 2 to 60 characters");
    const [minimum, maximum] = input.format === "league" ? [3, 12] : [4, 16];
    if (input.squadIds.length < minimum || input.squadIds.length > maximum) {
      throw new ApiError("validation_failed", `${input.format} competitions need ${minimum}-${maximum} squads`);
    }
    const id = crypto.randomUUID();
    await db.transaction(async (tx) => {
      await loadOrganizerFixtureSquads(tx, input.squadIds, organizerUserId);
      await tx.insert(competitions).values({ id, organizerUserId, name, format: input.format });
      await tx.insert(competitionEntries).values(input.squadIds.map((squadId, index) => ({ competitionId: id, squadId, seed: index + 1 })));
    });
    return load(id, organizerUserId);
  }

  async function respond(competitionId: string, squadId: string, input: RespondCompetitionEntryInput,
    actorId: string, now = new Date()) {
    await db.transaction(async (tx) => {
      const [competition] = await tx.select().from(competitions).where(eq(competitions.id, competitionId)).for("update");
      if (!competition) throw new ApiError("not_found", "Competition not found");
      if (competition.status !== "inviting") throw new ApiError("validation_failed", "Competition invitations are closed");
      const [entry] = await tx.select().from(competitionEntries).where(and(
        eq(competitionEntries.competitionId, competitionId), eq(competitionEntries.squadId, squadId))).for("update");
      if (!entry) throw new ApiError("not_found", "Competition invitation not found");
      if (entry.acceptedAt !== null || entry.declinedAt !== null) throw new ApiError("validation_failed", "This invitation already has a response");
      await requireSquadController(tx, squadId, actorId);
      await tx.update(competitionEntries).set(input.accept
        ? { acceptedAt: now, declinedAt: null, respondedBy: actorId }
        : { acceptedAt: null, declinedAt: now, respondedBy: actorId })
        .where(eq(competitionEntries.id, entry.id));
      const [pending] = await tx.select({ id: competitionEntries.id }).from(competitionEntries)
        .where(and(eq(competitionEntries.competitionId, competitionId),
          isNull(competitionEntries.acceptedAt), isNull(competitionEntries.declinedAt))).limit(1);
      if (!pending) await tx.update(competitions).set({ status: "active" }).where(eq(competitions.id, competitionId));
    });
    // The responder was authorised inside the locked transaction. A squad that just
    // declined is no longer eligible for later reads, but still receives this write result.
    return load(competitionId, undefined, now);
  }

  async function schedule(competitionId: string, input: ScheduleCompetitionRoundInput, actorId: string) {
    const [competition] = await db.select().from(competitions).where(eq(competitions.id, competitionId));
    if (!competition) throw new ApiError("not_found", "Competition not found");
    if (competition.organizerUserId !== actorId) throw new ApiError("forbidden", "Only the organiser can schedule");
    const entries = await db.select().from(competitionEntries)
      .where(eq(competitionEntries.competitionId, competitionId)).orderBy(asc(competitionEntries.seed));
    if (entries.some(entry => entry.acceptedAt === null && entry.declinedAt === null)) {
      throw new ApiError("validation_failed", "Every squad must answer before scheduling");
    }
    const accepted = entries.filter(entry => entry.acceptedAt !== null && entry.respondedBy !== null);
    const existing = (await load(competitionId, actorId)).fixtures;
    let pairings: { homeSquadId: string; awaySquadId: string }[];
    try {
      pairings = competition.format === "league"
        ? roundRobin(accepted.map(entry => entry.squadId)).filter(pairing => pairing.round === input.round)
        : knockoutBracket(entries.map(entry => ({ squadId: entry.squadId, squadName: entry.squadId,
            seed: entry.seed ?? 0, status: entryStatus(entry) })), existing)
          .find(round => round.round === input.round)?.ties
          .filter(tie => tie.home !== null && tie.away !== null && tie.matchId === null)
          .map(tie => ({ homeSquadId: tie.home!.squadId, awaySquadId: tie.away!.squadId })) ?? [];
    } catch {
      throw new ApiError("validation_failed", "This competition cannot schedule that round yet");
    }
    if (existing.some(fixture => fixture.round === input.round) || pairings.length !== input.fixtures.length) {
      throw new ApiError("validation_failed", "Supply one time and venue for every unscheduled tie");
    }
    const now = new Date();
    input.fixtures.forEach(fixture => assertCreateTiming(new Date(fixture.kickoffAt), now, 90));
    const venueIds = [...new Set(input.fixtures.map(fixture => fixture.venueId))];
    const availableVenues = venueIds.length === 0 ? [] : await db.select({ id: venues.id }).from(venues)
      .where(and(inArray(venues.id, venueIds), eq(venues.isActive, true)));
    if (availableVenues.length !== venueIds.length) {
      throw new ApiError("validation_failed", "Venue is not available");
    }
    const byId = new Map(accepted.map(entry => [entry.squadId, entry]));
    const createdIds: string[] = [];
    try {
      for (const [index, pairing] of pairings.entries()) {
        const fixture = input.fixtures[index]!;
        const home = byId.get(pairing.homeSquadId)!;
        const away = byId.get(pairing.awaySquadId)!;
        const created = await createMatchService(db).createSquadMatch({
          homeSquadId: home.squadId, awaySquadId: away.squadId,
          venueId: fixture.venueId, kickoffAt: fixture.kickoffAt,
          durationMin: 90, maxPlayers: null, teamMode: "none", requiredRoles: ["ball"], notes: null,
          asOrganizer: true,
        }, actorId, { competitionId, round: input.round,
          homeResponse: { at: home.acceptedAt!, by: home.respondedBy! },
          awayResponse: { at: away.acceptedAt!, by: away.respondedBy! } });
        createdIds.push(created.id);
      }
    } catch (error) {
      if (createdIds.length > 0) await db.delete(matches).where(inArray(matches.id, createdIds));
      throw error;
    }
    return load(competitionId, actorId);
  }

  async function setTiebreak(matchId: string, input: CompetitionTiebreakInput,
    actorId: string, now = new Date()) {
    const competitionId = await db.transaction(async (tx) => {
      const [match] = await tx.select().from(matches).where(eq(matches.id, matchId)).for("update");
      if (!match?.competitionId) throw new ApiError("not_found", "Competition fixture not found");
      const [competition] = await tx.select().from(competitions).where(eq(competitions.id, match.competitionId)).for("update");
      if (!competition) throw new ApiError("not_found", "Competition fixture not found");
      if (competition.organizerUserId !== actorId) throw new ApiError("forbidden", "Only the organiser can resolve a tie");
      if (competition.format !== "knockout" || match.resultOutcome !== "draw" || !countedFixture(match, now) ||
          (input.winnerSquadId !== match.squadId && input.winnerSquadId !== match.awaySquadId)) {
        throw new ApiError("validation_failed", "Choose a squad from a counted knockout draw");
      }
      // The choice can be corrected until the next round is scheduled from it; after that the
      // persisted fixtures already carry this winner, so changing it would split bracket and fixture.
      if (match.tiebreakWinnerSquadId !== null && match.tiebreakWinnerSquadId !== input.winnerSquadId) {
        const [downstream] = await tx.select({ id: matches.id }).from(matches).where(and(
          eq(matches.competitionId, competition.id),
          gt(matches.competitionRound, match.competitionRound ?? 0),
        )).limit(1);
        if (downstream) {
          throw new ApiError("validation_failed", "The next round is already scheduled from this tie");
        }
      }
      await tx.update(matches).set({ tiebreakWinnerSquadId: input.winnerSquadId, updatedAt: now }).where(eq(matches.id, matchId));
      return competition.id;
    });
    return load(competitionId, actorId, now);
  }

  return { list, get: load, create, respond, schedule, setTiebreak };
}
