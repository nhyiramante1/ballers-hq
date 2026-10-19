import { and, eq } from "drizzle-orm";
import {
  matchMvpAwards,
  matchMvpVotes,
  matchPlayers,
  matches,
  type Db,
} from "@campus-ball/db";
import type { MvpVoteSubmission } from "@campus-ball/shared";
import {
  canVoteForMvp,
  mvpContestKey,
  settleMvpContest,
} from "@campus-ball/shared/mvp";
import { ApiError } from "../errors";
import { retryPostgresDeadlock } from "../account/delete";
import { lockRatingInteraction, usersBlockEachOther } from "../moderation/service";
import { loadMatchForUpdate, recordEvent, type DbLike } from "../match/repository";
import { deriveStatus } from "../match/state";
import { ratingWindowIsOpen } from "../rating/window";

type VoteMatch = {
  ratingsRevealAt: Date | null;
  homeSquadId: string;
  awaySquadId: string | null;
  awaySquadAcceptedAt: Date | null;
  awaySquadDeclinedAt: Date | null;
};

function acceptedAwaySquadId(match: VoteMatch): string | null {
  return match.awaySquadId && match.awaySquadAcceptedAt && !match.awaySquadDeclinedAt
    ? match.awaySquadId
    : null;
}

async function loadVoteMatch(tx: DbLike, matchId: string): Promise<VoteMatch> {
  const [match] = await tx.select({
    ratingsRevealAt: matches.ratingsRevealAt,
    homeSquadId: matches.squadId,
    awaySquadId: matches.awaySquadId,
    awaySquadAcceptedAt: matches.awaySquadAcceptedAt,
    awaySquadDeclinedAt: matches.awaySquadDeclinedAt,
  }).from(matches).where(eq(matches.id, matchId));
  if (!match) throw new ApiError("not_found", "Match not found");
  return match;
}

async function assertOpenVoter(
  tx: DbLike,
  matchId: string,
  voterId: string,
  now: Date,
) {
  const loaded = await loadMatchForUpdate(tx, matchId);
  const match = await loadVoteMatch(tx, matchId);
  const [voter] = await tx.select().from(matchPlayers).where(and(
    eq(matchPlayers.matchId, matchId),
    eq(matchPlayers.userId, voterId),
  ));
  const status = deriveStatus(loaded.facts, loaded.players, loaded.roles, now);
  const windowOpen = Boolean(voter && ratingWindowIsOpen({
    status,
    ratingsRevealAt: match.ratingsRevealAt,
    checkedInAt: voter.checkedInAt,
    attendance: voter.attendance,
    now,
  }));
  if (!voter || !windowOpen) {
    throw new ApiError("rsvp_closed", "The MVP voting window is not open");
  }
  return { match, voter, windowOpen };
}

export async function submitMvpVote(
  db: Db,
  args: { matchId: string; voterId: string; candidatePlayerId: string; now?: Date },
): Promise<MvpVoteSubmission> {
  return retryPostgresDeadlock(() => db.transaction(async (tx) => {
    const initialNow = args.now ?? new Date();
    const { match, voter } = await assertOpenVoter(tx, args.matchId, args.voterId, initialNow);
    const [candidate] = await tx.select().from(matchPlayers).where(and(
      eq(matchPlayers.matchId, args.matchId),
      eq(matchPlayers.id, args.candidatePlayerId),
    ));
    if (!candidate) throw new ApiError("not_found", "Player not found");

    let blocked = false;
    if (candidate.userId && candidate.userId !== args.voterId) {
      await lockRatingInteraction(tx, args.voterId, candidate.userId);
      blocked = await usersBlockEachOther(tx, args.voterId, candidate.userId);
    }

    const decisionNow = args.now ?? new Date();
    const refreshed = await assertOpenVoter(tx, args.matchId, args.voterId, decisionNow);
    const awaySquadId = acceptedAwaySquadId(match);
    if (!canVoteForMvp(refreshed.voter, candidate, {
      windowOpen: refreshed.windowOpen,
      blocked,
      homeSquadId: match.homeSquadId,
      awaySquadId,
    })) {
      if (candidate.id === voter.id || candidate.userId === args.voterId) {
        throw new ApiError("forbidden", "You cannot vote for yourself");
      }
      throw new ApiError("forbidden", "This interaction is not available");
    }

    await tx.insert(matchMvpVotes).values({
      matchId: args.matchId,
      voterId: args.voterId,
      candidateMatchPlayerId: candidate.id,
    }).onConflictDoUpdate({
      target: [matchMvpVotes.matchId, matchMvpVotes.voterId],
      set: { candidateMatchPlayerId: candidate.id, updatedAt: decisionNow },
    });
    await recordEvent(tx, {
      kind: "mvp.vote_submitted",
      matchId: args.matchId,
      userId: args.voterId,
      payload: { candidatePlayerId: candidate.id },
    });
    return { matchId: args.matchId, candidatePlayerId: candidate.id };
  }));
}

export async function clearMvpVote(
  db: Db,
  args: { matchId: string; voterId: string; now?: Date },
): Promise<{ cleared: true }> {
  return retryPostgresDeadlock(() => db.transaction(async (tx) => {
    await assertOpenVoter(tx, args.matchId, args.voterId, args.now ?? new Date());
    await tx.delete(matchMvpVotes).where(and(
      eq(matchMvpVotes.matchId, args.matchId),
      eq(matchMvpVotes.voterId, args.voterId),
    ));
    await recordEvent(tx, {
      kind: "mvp.vote_cleared",
      matchId: args.matchId,
      userId: args.voterId,
    });
    return { cleared: true };
  }));
}

export type MvpSettlement = {
  contests: number;
  awards: number;
};

/** Called inside the ratings reveal transaction; it never owns a second clock or commit. */
export async function settleMatchMvp(
  tx: DbLike,
  args: {
    matchId: string;
    homeSquadId: string;
    awaySquadId: string | null;
    awardedAt: Date;
  },
): Promise<MvpSettlement> {
  const [players, votes] = await Promise.all([
    tx.select().from(matchPlayers).where(eq(matchPlayers.matchId, args.matchId)),
    tx.select().from(matchMvpVotes).where(eq(matchMvpVotes.matchId, args.matchId)),
  ]);
  const playerById = new Map(players.map((player) => [player.id, player]));
  const voterByUserId = new Map(players.flatMap((player) =>
    player.userId ? [[player.userId, player] as const] : []));
  const grouped = new Map<string, { candidatePlayerId: string }[]>();
  for (const vote of votes) {
    const voter = voterByUserId.get(vote.voterId);
    const candidate = playerById.get(vote.candidateMatchPlayerId);
    if (!voter || !candidate || candidate.userId === vote.voterId) continue;
    const context = { homeSquadId: args.homeSquadId, awaySquadId: args.awaySquadId };
    const contest = mvpContestKey(voter, context);
    if (contest === null || contest !== mvpContestKey(candidate, context)) continue;
    const ballots = grouped.get(contest) ?? [];
    ballots.push({ candidatePlayerId: candidate.id });
    grouped.set(contest, ballots);
  }

  let awards = 0;
  for (const ballots of grouped.values()) {
    const outcome = settleMvpContest(ballots);
    if (outcome.status !== "awarded") continue;
    for (const playerId of outcome.winnerPlayerIds) {
      const voteCount = ballots.filter((ballot) => ballot.candidatePlayerId === playerId).length;
      await tx.insert(matchMvpAwards).values({
        matchId: args.matchId,
        candidateMatchPlayerId: playerId,
        voteCount,
        awardedAt: args.awardedAt,
      }).onConflictDoNothing({
        target: [matchMvpAwards.matchId, matchMvpAwards.candidateMatchPlayerId],
      });
      awards += 1;
    }
  }
  return { contests: grouped.size, awards };
}
