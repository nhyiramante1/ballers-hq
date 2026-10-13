import { and, asc, desc, eq, gte, inArray, isNull, or } from "drizzle-orm";
import {
  matchPlayers,
  matches,
  profiles,
  ratingHistory,
  squads,
  userBlocks,
  type Db,
} from "@campus-ball/db";
import { MIN_RATERS_TO_APPLY, type MatchStatus } from "@campus-ball/shared";
import type { PublicMatchResult, SquadCrestChoice } from "@campus-ball/shared/contract";
import { footballDisplayName } from "@campus-ball/shared/player-name";
import { squadCrest } from "@campus-ball/shared/squad";

export type ResultCardMvpCandidate = {
  userId: string;
  name: string;
  score: number;
  raterCount: number;
  publiclyVisible: boolean;
  hasParticipantBlock: boolean;
};

export type ResultCardMvp = Pick<ResultCardMvpCandidate, "name" | "score" | "raterCount">;

export type ResultCardSquad = {
  name: string;
  crest: SquadCrestChoice | null;
};

export type ResultCardData = {
  id: string;
  status: MatchStatus;
  home: ResultCardSquad;
  away: ResultCardSquad | null;
  opponentName: string | null;
  result: PublicMatchResult | null;
  ratingsRevealed: boolean;
  mvp: ResultCardMvp | null;
};

export function selectResultCardMvp(
  ratingsRevealed: boolean,
  candidates: readonly ResultCardMvpCandidate[],
): ResultCardMvp | null {
  if (!ratingsRevealed) return null;

  const winner = candidates
    .filter((candidate) =>
      candidate.raterCount >= MIN_RATERS_TO_APPLY &&
      candidate.publiclyVisible &&
      !candidate.hasParticipantBlock)
    .toSorted((left, right) =>
      right.score - left.score ||
      right.raterCount - left.raterCount ||
      left.name.localeCompare(right.name) ||
      left.userId.localeCompare(right.userId))[0];

  return winner
    ? { name: winner.name, score: Math.round(winner.score), raterCount: winner.raterCount }
    : null;
}

function stableIndex(seed: string, length: number): number {
  let hash = 2166136261;
  for (const character of seed) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % length;
}

export function resultCardHeadline(args: {
  matchId: string;
  venueName: string;
  homeName: string;
  awayName: string | null;
  result: PublicMatchResult | null;
  attendance: number;
  mvp: ResultCardMvp | null;
}): string {
  const scored = args.result?.homeScore !== null && args.result?.homeScore !== undefined &&
    args.result.awayScore !== null && args.result.awayScore !== undefined;
  const totalGoals = scored ? args.result!.homeScore! + args.result!.awayScore! : null;
  const margin = scored ? Math.abs(args.result!.homeScore! - args.result!.awayScore!) : null;
  const options: string[] = [];

  if (args.mvp) {
    return `${args.mvp.name} steals the show with an ${args.mvp.score}.`;
  }
  if (totalGoals !== null && totalGoals >= 5) options.push(`A ${totalGoals}-goal night at ${args.venueName}.`);
  if (margin !== null && margin <= 1 && args.awayName) options.push(`${args.homeName} and ${args.awayName} go to the wire.`);
  if (args.attendance >= 16) options.push(`${args.attendance} turned out at ${args.venueName}.`);
  if (args.awayName) options.push(`Full time: ${args.homeName} v ${args.awayName}.`);
  options.push(`Full time at ${args.venueName}.`);

  return options[stableIndex(args.matchId, options.length)]!;
}

export function resultCardBlockedCandidateIds(
  candidateIds: readonly string[],
  participantIds: readonly string[],
  blockRows: readonly { blockerId: string; blockedUserId: string }[],
): Set<string> {
  const candidates = new Set(candidateIds);
  const participants = new Set(participantIds);
  const blockedCandidates = new Set<string>();

  for (const block of blockRows) {
    if (candidates.has(block.blockerId) && participants.has(block.blockedUserId)) {
      blockedCandidates.add(block.blockerId);
    }
    if (candidates.has(block.blockedUserId) && participants.has(block.blockerId)) {
      blockedCandidates.add(block.blockedUserId);
    }
  }

  return blockedCandidates;
}

export async function loadResultCardData(db: Db, slug: string): Promise<ResultCardData | null> {
  const [row] = await db.select({
    id: matches.id,
    status: matches.status,
    opponentName: matches.opponentName,
    awaySquadId: matches.awaySquadId,
    ratingsRevealedAt: matches.ratingsRevealedAt,
    homeName: squads.name,
    homeCrest: squads.crest,
    homeCrestPrimary: squads.crestPrimary,
    homeCrestSecondary: squads.crestSecondary,
  }).from(matches)
    .innerJoin(squads, eq(squads.id, matches.squadId))
    .where(eq(matches.slug, slug));
  if (!row) return null;

  const [away] = row.awaySquadId === null
    ? []
    : await db.select({
        name: squads.name,
        crest: squads.crest,
        crestPrimary: squads.crestPrimary,
        crestSecondary: squads.crestSecondary,
      }).from(squads).where(and(eq(squads.id, row.awaySquadId), isNull(squads.suspendedAt)));

  const ratingsRevealed = row.ratingsRevealedAt !== null;
  let mvp: ResultCardMvp | null = null;
  if (ratingsRevealed) {
    const participantRows = await db.select({ userId: matchPlayers.userId })
      .from(matchPlayers)
      .where(eq(matchPlayers.matchId, row.id));
    const participantIds = participantRows.flatMap((player) => player.userId ? [player.userId] : []);
    const candidateRows = await db.select({
      userId: ratingHistory.userId,
      displayName: profiles.displayName,
      nickname: profiles.nickname,
      score: ratingHistory.matchScore,
      raterCount: ratingHistory.raterCount,
      visibility: profiles.visibility,
    }).from(ratingHistory)
      .innerJoin(profiles, eq(profiles.userId, ratingHistory.userId))
      .where(and(
        eq(ratingHistory.matchId, row.id),
        gte(ratingHistory.raterCount, MIN_RATERS_TO_APPLY),
        isNull(profiles.suspendedAt),
      ))
      .orderBy(desc(ratingHistory.matchScore), desc(ratingHistory.raterCount), asc(profiles.displayName));
    const candidateIds = candidateRows.map((candidate) => candidate.userId);
    const blockRows = candidateIds.length === 0 || participantIds.length === 0
      ? []
      : await db.select({
          blockerId: userBlocks.blockerId,
          blockedUserId: userBlocks.blockedUserId,
        })
          .from(userBlocks)
          .where(or(
            and(
              inArray(userBlocks.blockerId, candidateIds),
              inArray(userBlocks.blockedUserId, participantIds),
            ),
            and(
              inArray(userBlocks.blockerId, participantIds),
              inArray(userBlocks.blockedUserId, candidateIds),
            ),
          ));
    const blockedCandidates = resultCardBlockedCandidateIds(candidateIds, participantIds, blockRows);
    mvp = selectResultCardMvp(true, candidateRows.map((candidate) => ({
      userId: candidate.userId,
      name: footballDisplayName({ displayName: candidate.displayName, nickname: candidate.nickname }),
      score: candidate.score,
      raterCount: candidate.raterCount,
      publiclyVisible: candidate.visibility === "public",
      hasParticipantBlock: blockedCandidates.has(candidate.userId),
    })));
  }

  return {
    id: row.id,
    status: row.status,
    home: {
      name: row.homeName,
      crest: squadCrest(row.homeCrest, row.homeCrestPrimary, row.homeCrestSecondary),
    },
    away: away ? {
      name: away.name,
      crest: squadCrest(away.crest, away.crestPrimary, away.crestSecondary),
    } : null,
    opponentName: row.opponentName,
    result: null,
    ratingsRevealed,
    mvp,
  };
}
