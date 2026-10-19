import { MIN_MVP_BALLOTS, type Attendance } from "../types";
export { PODIUM_SHIRT_PAIRS, podiumShirtPairs, type PodiumShirtPair } from './podium-shirts';

export type MvpParticipant = {
  id: string;
  userId: string | null;
  checkedInAt: Date | string | null;
  attendance: Attendance;
  squadId?: string | null;
  isVerified?: boolean;
};

export type MvpMatchContext = {
  windowOpen: boolean;
  blocked: boolean;
  /** Non-null only when an accepted squad match has two persisted sides. */
  homeSquadId?: string | null;
  awaySquadId?: string | null;
};

export function mvpAttended(
  player: Pick<MvpParticipant, "checkedInAt" | "attendance">,
): boolean {
  return player.checkedInAt !== null || player.attendance === "present";
}

/**
 * MVP is one overall contest for ordinary matches and one contest per persisted side for an
 * accepted squad match. A null return means the participant cannot belong to a ballot.
 */
export function mvpContestKey(
  player: Pick<MvpParticipant, "squadId">,
  match: Pick<MvpMatchContext, "homeSquadId" | "awaySquadId">,
): string | null {
  if (!match.awaySquadId) return "overall";
  return player.squadId === match.homeSquadId || player.squadId === match.awaySquadId
    ? player.squadId ?? null
    : null;
}

export function canVoteForMvp(
  voter: MvpParticipant | null | undefined,
  candidate: MvpParticipant | null | undefined,
  match: MvpMatchContext,
): boolean {
  if (!voter?.userId || !candidate || !match.windowOpen || match.blocked) return false;
  if (voter.isVerified === false || candidate.isVerified === false) return false;
  if (!mvpAttended(voter) || !mvpAttended(candidate)) return false;
  if (voter.id === candidate.id || voter.userId === candidate.userId) return false;
  const voterContest = mvpContestKey(voter, match);
  return voterContest !== null && voterContest === mvpContestKey(candidate, match);
}

export type MvpContestOutcome =
  | { status: "not_enough" }
  | { status: "awarded"; winnerPlayerIds: string[] };

/** Pure plurality settlement. Vote totals stay server-internal; ties remain joint awards. */
export function settleMvpContest(
  ballots: readonly { candidatePlayerId: string }[],
  minimum = MIN_MVP_BALLOTS,
): MvpContestOutcome {
  if (ballots.length < minimum) return { status: "not_enough" };
  const totals = new Map<string, number>();
  for (const ballot of ballots) {
    totals.set(ballot.candidatePlayerId, (totals.get(ballot.candidatePlayerId) ?? 0) + 1);
  }
  const top = Math.max(...totals.values());
  return {
    status: "awarded",
    winnerPlayerIds: [...totals.entries()]
      .filter(([, votes]) => votes === top)
      .map(([playerId]) => playerId)
      .sort(),
  };
}
