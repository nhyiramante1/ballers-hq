import { matches } from '@campus-ball/db';
import type { MatchResult } from '@campus-ball/shared';
import { isOffAppResultMatch, RESULT_WINDOW_MS } from './result';
import { matchEndsAt } from './state';

export function projectMatchResult(
  match: typeof matches.$inferSelect,
  now: Date,
  forfeitSuggestedFor: ("home" | "away")[] = [],
): MatchResult | null {
  if (!isOffAppResultMatch(match) && (match.awaySquadId === null || match.awaySquadAcceptedAt === null ||
      (match.organizerUserId !== null && match.homeSquadAcceptedAt === null) ||
      match.awaySquadDeclinedAt !== null || match.cancelledAt !== null)) return null;
  const endsAt = matchEndsAt(match);
  const reportClosesAt = new Date(endsAt.getTime() + RESULT_WINDOW_MS);
  const status = match.resultRevision === 0
    ? (now >= reportClosesAt ? "closed_unreported" as const : "unreported" as const)
    : match.resultDisputedAt !== null
      ? "disputed" as const
      : match.resultChallengeClosesAt !== null && now >= match.resultChallengeClosesAt
        ? "final" as const
        : "pending" as const;
  return {
    status,
    reportClosesAt: reportClosesAt.toISOString(),
    revision: match.resultRevision,
    outcome: match.resultOutcome,
    forfeitedSide: match.resultForfeitedSide,
    homeScore: match.resultHomeScore,
    awayScore: match.resultAwayScore,
    reportedAt: match.resultReportedAt?.toISOString() ?? null,
    challengeClosesAt: match.resultChallengeClosesAt?.toISOString() ?? null,
    disputeWindowOpen: status === "disputed" && match.resultChallengeClosesAt !== null &&
      now < match.resultChallengeClosesAt,
    disputedBySide: match.resultDisputedBySquadId === null ? null
      : match.resultDisputedBySquadId === match.squadId ? "home" : "away",
    forfeitSuggestedFor,
  };
}
