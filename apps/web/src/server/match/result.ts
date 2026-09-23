import { and, eq, inArray, isNull } from "drizzle-orm";
import { matches, squadMembers, squads } from "@campus-ball/db";
import type { Db } from "@campus-ball/db";
import type {
  MatchResultOutcome,
  ReportMatchResultInput,
  ReviseMatchResultInput,
} from "@campus-ball/shared";
import { ApiError } from "../errors";
import { loadSquadMatchAuthority } from "./authority";
import { loadMatchForUpdate, recordEvent, type DbLike } from "./repository";
import {
  notifyMatchResultDisputeChanged,
  notifyMatchResultReported,
} from "../push/match-events";
import { bestEffortApnsSender } from "../push/runtime";
import type { ApnsSender } from "../push/apns";
import {
  canChallengeMatchResult,
  canReportMatchResult,
  type ResultAuthoritySubject,
} from "@campus-ball/shared/match-result-authority";

export const RESULT_WINDOW_MS = 72 * 60 * 60 * 1_000;

export function outcomeFromScore(homeScore: number, awayScore: number): MatchResultOutcome {
  if (homeScore > awayScore) return "home_win";
  if (homeScore < awayScore) return "away_win";
  return "draw";
}

type LockedMatch = typeof matches.$inferSelect;

function resultAuthoritySubject(match: LockedMatch): ResultAuthoritySubject {
  return {
    organizerUserId: match.organizerUserId,
    resultReportedBy: match.resultReportedBy,
  };
}

function assertAcceptedSquadMatch(match: LockedMatch): asserts match is LockedMatch & { awaySquadId: string } {
  if (match.awaySquadId === null || match.awaySquadAcceptedAt === null ||
      match.awaySquadDeclinedAt !== null || match.cancelledAt !== null ||
      (match.organizerUserId !== null &&
        (match.homeSquadAcceptedAt === null || match.homeSquadDeclinedAt !== null))) {
    throw new ApiError("validation_failed", "Only an accepted squad match can have a result");
  }
}

async function assertActiveResultSquads(tx: DbLike, match: LockedMatch & { awaySquadId: string }) {
  const activeSquads = await tx.select({ id: squads.id }).from(squads).where(and(
    inArray(squads.id, [match.squadId, match.awaySquadId]),
    isNull(squads.archivedAt),
    isNull(squads.suspendedAt),
  ));
  if (activeSquads.length !== 2) throw new ApiError("not_found", "Match not found");
}

async function controllerUserIds(tx: DbLike, squadId: string): Promise<string[]> {
  const rows = await tx.select({ userId: squadMembers.userId }).from(squadMembers).where(and(
    eq(squadMembers.squadId, squadId), inArray(squadMembers.role, ["owner", "manager"]),
  ));
  return rows.map(row => row.userId);
}

async function homeResultRecipients(tx: DbLike, match: LockedMatch, actorId: string): Promise<string[]> {
  return [...new Set([match.hostId, ...await controllerUserIds(tx, match.squadId)])]
    .filter(userId => userId !== actorId);
}

async function resultOwnerRecipients(tx: DbLike, match: LockedMatch, actorId: string): Promise<string[]> {
  const subject = resultAuthoritySubject(match);
  if (subject.organizerUserId !== null && subject.resultReportedBy === subject.organizerUserId) {
    return subject.organizerUserId === actorId ? [] : [subject.organizerUserId];
  }
  return homeResultRecipients(tx, match, actorId);
}

function resultPayload(match: LockedMatch, revision: number, representedSide: "home" | "away") {
  return {
    revision,
    outcome: match.resultOutcome,
    forfeitedSide: match.resultForfeitedSide,
    homeScore: match.resultHomeScore,
    awayScore: match.resultAwayScore,
    representedSide,
  };
}

export async function reportMatchResult(db: Db, args: {
  matchId: string;
  actorId: string;
  input: ReportMatchResultInput;
  /** Test-only clock. Production deliberately samples after the match lock is acquired. */
  now?: Date;
}, sender: ApnsSender | null = bestEffortApnsSender()): Promise<{ revision: number }> {
  const decision = await db.transaction(async (tx) => {
    const loaded = await loadMatchForUpdate(tx, args.matchId);
    const now = args.now ?? new Date();
    const match = loaded.match;
    if (!match) throw new Error("Locked match row is unavailable");

    if (match.resultRevision !== args.input.expectedRevision) {
      throw new ApiError("lineup_conflict", "The match result changed. Refresh before reporting again.");
    }
    assertAcceptedSquadMatch(match);
    await assertActiveResultSquads(tx, match);

    const endsAt = new Date(match.kickoffAt.getTime() + match.durationMin * 60_000);
    const reportClosesAt = new Date(endsAt.getTime() + RESULT_WINDOW_MS);
    if (now < endsAt) {
      throw new ApiError("validation_failed", "The result can be reported after the final whistle");
    }
    if (now >= reportClosesAt) {
      throw new ApiError("validation_failed", "The result reporting window has closed");
    }

    const authority = await loadSquadMatchAuthority(tx, match, args.actorId, now);
    const resultAuthority = resultAuthoritySubject(match);
    if (!canReportMatchResult(resultAuthority, args.actorId, authority)) {
      throw new ApiError("forbidden", resultAuthority.organizerUserId === null
        ? "Only a home squad controller can report this result"
        : "Only the match organiser can report this result");
    }

    const homeScore = args.input.kind === "score" ? args.input.homeScore : null;
    const awayScore = args.input.kind === "score" ? args.input.awayScore : null;
    const forfeitedSide = args.input.kind === "forfeit" ? args.input.forfeitedSide : null;
    const outcome = args.input.kind === "score"
      ? outcomeFromScore(args.input.homeScore, args.input.awayScore)
      : args.input.kind === "forfeit"
        ? args.input.forfeitedSide === "home"
          ? "away_win" as const
          : args.input.forfeitedSide === "away"
            ? "home_win" as const
            : null
        : args.input.outcome;
    const corrected = match.resultRevision > 0;
    const revision = match.resultRevision + 1;
    const challengeClosesAt = new Date(now.getTime() + RESULT_WINDOW_MS);

    await tx.update(matches).set({
      resultOutcome: outcome,
      resultHomeScore: homeScore,
      resultAwayScore: awayScore,
      resultForfeitedSide: forfeitedSide,
      resultReportedAt: now,
      resultReportedBy: args.actorId,
      resultChallengeClosesAt: challengeClosesAt,
      // Deliberately preserve resultDisputedAt: correcting cannot erase the away side's challenge.
      resultRevision: revision,
      updatedAt: now,
    }).where(eq(matches.id, match.id));
    await recordEvent(tx, {
      kind: corrected ? "match.result_corrected" : "match.result_reported",
      matchId: match.id,
      userId: args.actorId,
      payload: {
        revision,
        outcome,
        homeScore,
        awayScore,
        forfeitedSide,
        representedSide: resultAuthority.organizerUserId === null ? "home" : "organizer",
      },
    });
    const recipientSquadIds = resultAuthoritySubject(match).organizerUserId === null
      ? [match.awaySquadId]
      : [match.squadId, match.awaySquadId];
    const recipientUserIds = [...new Set((await Promise.all(
      recipientSquadIds.map(squadId => controllerUserIds(tx, squadId)),
    )).flat())].filter(userId => userId !== args.actorId);
    return { revision, outcome, homeScore, awayScore, forfeitedSide, corrected, recipientUserIds };
  });
  await notifyMatchResultReported(db, sender, args.matchId, decision, decision.recipientUserIds,
    decision.corrected);
  return { revision: decision.revision };
}

export async function disputeMatchResult(db: Db, args: {
  matchId: string;
  actorId: string;
  input: ReviseMatchResultInput;
  /** Test-only clock. Production deliberately samples after the match lock is acquired. */
  now?: Date;
}, sender: ApnsSender | null = bestEffortApnsSender()): Promise<{ revision: number }> {
  const decision = await db.transaction(async (tx) => {
    const loaded = await loadMatchForUpdate(tx, args.matchId);
    const now = args.now ?? new Date();
    const match = loaded.match;
    if (!match) throw new Error("Locked match row is unavailable");
    if (match.resultRevision !== args.input.expectedRevision) {
      throw new ApiError("lineup_conflict", "The match result changed. Refresh before disputing it.");
    }
    assertAcceptedSquadMatch(match);
    await assertActiveResultSquads(tx, match);
    if (match.resultRevision === 0 || match.resultChallengeClosesAt === null) {
      throw new ApiError("validation_failed", "There is no reported result to dispute");
    }
    if (now >= match.resultChallengeClosesAt) {
      throw new ApiError("validation_failed", "The result challenge window has closed");
    }
    if (match.resultDisputedAt !== null) {
      throw new ApiError("validation_failed", "This result is already disputed");
    }
    const authority = await loadSquadMatchAuthority(tx, match, args.actorId, now);
    const resultAuthority = resultAuthoritySubject(match);
    if (!canChallengeMatchResult(resultAuthority, authority)) {
      throw new ApiError("forbidden", "Only an eligible squad controller can dispute this result");
    }

    const revision = match.resultRevision + 1;
    await tx.update(matches).set({
      resultDisputedAt: now,
      resultRevision: revision,
      updatedAt: now,
    }).where(eq(matches.id, match.id));
    await recordEvent(tx, {
      kind: "match.result_disputed",
      matchId: match.id,
      userId: args.actorId,
      payload: resultPayload(match, revision,
        resultAuthority.organizerUserId !== null && authority.controlsHome ? "home" : "away"),
    });
    return { revision, recipientUserIds: await resultOwnerRecipients(tx, match, args.actorId) };
  });
  await notifyMatchResultDisputeChanged(db, sender, args.matchId, true, decision.recipientUserIds);
  return { revision: decision.revision };
}

export async function withdrawMatchResultDispute(db: Db, args: {
  matchId: string;
  actorId: string;
  input: ReviseMatchResultInput;
  /** Test-only clock. Production deliberately samples after the match lock is acquired. */
  now?: Date;
}, sender: ApnsSender | null = bestEffortApnsSender()): Promise<{ revision: number }> {
  const decision = await db.transaction(async (tx) => {
    const loaded = await loadMatchForUpdate(tx, args.matchId);
    const now = args.now ?? new Date();
    const match = loaded.match;
    if (!match) throw new Error("Locked match row is unavailable");
    if (match.resultRevision !== args.input.expectedRevision) {
      throw new ApiError("lineup_conflict", "The match result changed. Refresh before withdrawing the dispute.");
    }
    assertAcceptedSquadMatch(match);
    await assertActiveResultSquads(tx, match);
    if (match.resultRevision === 0 || match.resultChallengeClosesAt === null || match.resultDisputedAt === null) {
      throw new ApiError("validation_failed", "This result is not disputed");
    }
    if (now >= match.resultChallengeClosesAt) {
      throw new ApiError("validation_failed", "The result challenge window has closed");
    }
    const authority = await loadSquadMatchAuthority(tx, match, args.actorId, now);
    const resultAuthority = resultAuthoritySubject(match);
    if (!canChallengeMatchResult(resultAuthority, authority)) {
      throw new ApiError("forbidden", "Only an eligible squad controller can withdraw this dispute");
    }

    const revision = match.resultRevision + 1;
    await tx.update(matches).set({
      resultDisputedAt: null,
      resultRevision: revision,
      updatedAt: now,
    }).where(eq(matches.id, match.id));
    await recordEvent(tx, {
      kind: "match.result_dispute_withdrawn",
      matchId: match.id,
      userId: args.actorId,
      payload: resultPayload(match, revision,
        resultAuthority.organizerUserId !== null && authority.controlsHome ? "home" : "away"),
    });
    return { revision, recipientUserIds: await resultOwnerRecipients(tx, match, args.actorId) };
  });
  await notifyMatchResultDisputeChanged(db, sender, args.matchId, false, decision.recipientUserIds);
  return { revision: decision.revision };
}
