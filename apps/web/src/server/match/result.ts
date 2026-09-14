import { and, eq, inArray, isNull } from "drizzle-orm";
import { matches, squads } from "@campus-ball/db";
import type { Db } from "@campus-ball/db";
import type { MatchResultOutcome, ReportMatchResultInput } from "@campus-ball/shared";
import { ApiError } from "../errors";
import { loadSquadMatchAuthority } from "./authority";
import { loadMatchForUpdate, recordEvent } from "./repository";
import { notifyMatchResultReported } from "../push/match-events";
import { bestEffortApnsSender } from "../push/runtime";
import type { ApnsSender } from "../push/apns";

export const RESULT_WINDOW_MS = 72 * 60 * 60 * 1_000;

export function outcomeFromScore(homeScore: number, awayScore: number): MatchResultOutcome {
  if (homeScore > awayScore) return "home_win";
  if (homeScore < awayScore) return "away_win";
  return "draw";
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
    if (match.resultRevision !== 0) {
      throw new ApiError("validation_failed", "Result corrections are not available in this release slice");
    }
    if (match.awaySquadId === null || match.awaySquadAcceptedAt === null ||
        match.awaySquadDeclinedAt !== null || match.cancelledAt !== null) {
      throw new ApiError("validation_failed", "Only an accepted squad match can have a result");
    }
    const activeSquads = await tx.select({ id: squads.id }).from(squads).where(and(
      inArray(squads.id, [match.squadId, match.awaySquadId]),
      isNull(squads.archivedAt),
      isNull(squads.suspendedAt),
    ));
    if (activeSquads.length !== 2) throw new ApiError("not_found", "Match not found");

    const endsAt = new Date(match.kickoffAt.getTime() + match.durationMin * 60_000);
    const reportClosesAt = new Date(endsAt.getTime() + RESULT_WINDOW_MS);
    if (now < endsAt) {
      throw new ApiError("validation_failed", "The result can be reported after the final whistle");
    }
    if (now >= reportClosesAt) {
      throw new ApiError("validation_failed", "The result reporting window has closed");
    }

    const authority = await loadSquadMatchAuthority(tx, match, args.actorId, now);
    if (!authority.controlsHome) {
      throw new ApiError("forbidden", "Only a home squad controller can report this result");
    }

    const homeScore = args.input.kind === "score" ? args.input.homeScore : null;
    const awayScore = args.input.kind === "score" ? args.input.awayScore : null;
    const outcome = args.input.kind === "score"
      ? outcomeFromScore(args.input.homeScore, args.input.awayScore)
      : args.input.outcome;
    const revision = match.resultRevision + 1;
    const challengeClosesAt = new Date(now.getTime() + RESULT_WINDOW_MS);

    await tx.update(matches).set({
      resultOutcome: outcome,
      resultHomeScore: homeScore,
      resultAwayScore: awayScore,
      resultReportedAt: now,
      resultChallengeClosesAt: challengeClosesAt,
      resultRevision: revision,
      updatedAt: now,
    }).where(eq(matches.id, match.id));
    await recordEvent(tx, {
      kind: "match.result_reported",
      matchId: match.id,
      userId: args.actorId,
      payload: { revision, outcome, homeScore, awayScore, representedSide: "home" },
    });
    return { revision, outcome, homeScore, awayScore };
  });
  await notifyMatchResultReported(db, sender, args.matchId, args.actorId, decision);
  return { revision: decision.revision };
}
