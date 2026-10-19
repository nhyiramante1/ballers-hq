import { loadLatenessAudits } from "../rating/lateness";
import { and, asc, desc, eq, gte, inArray, isNull, ne, or } from "drizzle-orm";
import {
  matchMvpAwards,
  matchPlayers,
  matches,
  profiles,
  ratingHistory,
  ratings,
  squads,
  userBlocks,
  venues,
  type Db,
} from "@campus-ball/db";
import { MIN_RATERS_TO_APPLY, type MatchStatus } from "@campus-ball/shared";
import type { PublicMatchResult, SquadCrestChoice, TeamColour } from "@campus-ball/shared/contract";
import { footballDisplayName } from "@campus-ball/shared/player-name";
import { engineScoreToRatingStars, formatRating100, ratingAdjustment, type RatingAdjustment } from "@campus-ball/shared/rating";
import { squadCrest } from "@campus-ball/shared/squad";
import { resultCardVersion } from "./result-card-version";

export type ResultCardMvpCandidate = {
  dayRating?: number | null;
  adjustment?: RatingAdjustment;
  userId: string;
  name: string;
  score: number;
  raterCount: number;
  publiclyVisible: boolean;
  hasParticipantBlock: boolean;
};

/**
 * The card's MVP. **A settled vote wins over the top rating** (#203, owner-approved design): once a
 * squad has voted, two different people must never both be called MVP. `score` is the winner's
 * revealed match rating when they have one (null for joint winners or an unrated winner).
 */
export type ResultCardMvp = {
  dayRating?: number | null;
  adjustment?: RatingAdjustment;
  name: string;
  score: number | null;
  raterCount: number;
  voted: boolean;
};

export type ResultCardSquad = {
  name: string;
  crest: SquadCrestChoice | null;
  /** A squad-only game's side, coloured by its kit rather than a crest (owner, 2026-10-18). */
  kit?: TeamColour;
};

/** "Black", "White": how a squad-only game names its two sides when a score is reported. */
export function kitSideName(colour: TeamColour): string {
  return colour.charAt(0).toUpperCase() + colour.slice(1);
}

export type ResultCardData = {
  version?: string;
  title?: string | null;
  id: string;
  status: MatchStatus;
  home: ResultCardSquad;
  away: ResultCardSquad | null;
  opponentName: string | null;
  result: PublicMatchResult | null;
  /** The reported score, final or still inside its dispute window; null when none or disputed. */
  score: ResultCardScore | null;
  /** Players who took part: checked in, or marked present or late (including vouches). */
  playedCount: number;
  ratingsRevealed: boolean;
  mvp: ResultCardMvp | null;
};

export type ResultCardScore = { home: number; away: number; pending: boolean };

/**
 * Owner's call, 2026-10-13: a reported score shows while its dispute window is open, marked
 * pending, because the score is the best line on the card. A disputed result shows nothing; a
 * walkover has no score to show. Mirrors `projectMatchResult`'s pending/final split.
 */
export function resultCardScore(row: {
  awaySquadId: string | null;
  opponentName?: string | null;
  awaySquadAcceptedAt: Date | null;
  cancelledAt: Date | null;
  resultRevision: number;
  resultDisputedAt: Date | null;
  resultChallengeClosesAt: Date | null;
  resultHomeScore: number | null;
  resultAwayScore: number | null;
}, now: Date): ResultCardScore | null {
  // Off-app opponent or a squad-only game: no other squad to accept or dispute it.
  const offApp = row.awaySquadId === null && row.cancelledAt === null;
  if (!offApp && (row.awaySquadId === null || row.awaySquadAcceptedAt === null || row.cancelledAt !== null)) return null;
  if (row.resultRevision === 0 || row.resultDisputedAt !== null) return null;
  if (row.resultHomeScore === null || row.resultAwayScore === null) return null;
  const final = row.resultChallengeClosesAt !== null && now >= row.resultChallengeClosesAt;
  return { home: row.resultHomeScore, away: row.resultAwayScore, pending: !final };
}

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
    ? { name: winner.name, score: Math.round(winner.score), raterCount: winner.raterCount, voted: false,
      ...(winner.dayRating !== undefined ? { dayRating: winner.dayRating } : {}),
      ...(winner.adjustment ? { adjustment: winner.adjustment } : {}) }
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

export function resultCardDayRating(scores: readonly number[]): number | null {
  if (scores.length < MIN_RATERS_TO_APPLY) return null;
  const average = scores.reduce((total, score) => total + engineScoreToRatingStars(score), 0) / scores.length;
  return Math.round(average * 10) / 5;
}

export function withRating(score: number): string {
  const spoken = formatRating100(score);
  const an = spoken.startsWith('8') || spoken === '11' || spoken === '18';
  return `${an ? 'an' : 'a'} ${spoken}`;
}

export function resultCardRating(mvp: ResultCardMvp): string | null {
  if (mvp.dayRating === null || (mvp.dayRating === undefined && mvp.score === null)) return null;
  return mvp.dayRating === undefined ? formatRating100(mvp.score) : formatRating100(mvp.dayRating, 'ten');
}

export function resultCardHeadline(args: {
  matchId: string;
  venueName: string;
  homeName: string;
  awayName: string | null;
  result: PublicMatchResult | null;
  /** The card's score, which includes a pending one; preferred over the final-only `result`. */
  score?: ResultCardScore | null;
  attendance: number;
  mvp: ResultCardMvp | null;
}): string {
  const home = args.score?.home ?? args.result?.homeScore ?? null;
  const away = args.score?.away ?? args.result?.awayScore ?? null;
  const scored = home !== null && away !== null;
  const totalGoals = scored ? home + away : null;
  const margin = scored ? Math.abs(home - away) : null;
  const options: string[] = [];

  if (args.mvp) {
    if (args.mvp.name.includes(" & ")) return `${args.mvp.name} share MVP.`;
    const rating = resultCardRating(args.mvp);
    return rating === null
      ? `${args.mvp.name} is the squad's MVP.`
      : `${args.mvp.name} steals the show with ${withRating(Number(rating))}.`;
  }
  // A known score always leads: "Full time" lines are only for matches without one (owner, 2026-10-14).
  if (scored && args.awayName) {
    const winner = home > away ? args.homeName : args.awayName;
    const big = Math.max(home, away);
    const small = Math.min(home, away);
    if (home === away) options.push(`${args.homeName} and ${args.awayName} share it ${home}-${away}.`);
    else options.push(`${winner} win ${big}-${small}.`);
    if (totalGoals !== null && totalGoals >= 5) options.push(`A ${totalGoals}-goal night at ${args.venueName}.`);
    if (margin !== null && margin === 1) options.push(`${args.homeName} and ${args.awayName} go to the wire.`);
    return options[stableIndex(args.matchId, options.length)]!;
  }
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

export async function loadResultCardData(db: Db, slug: string, now = new Date()): Promise<ResultCardData | null> {
  const [row] = await db.select({
    id: matches.id,
    title: matches.title,
    status: matches.status,
    kickoffAt: matches.kickoffAt,
    venueName: venues.name,
    timezone: squads.timezone,
    opponentName: matches.opponentName,
    awaySquadId: matches.awaySquadId,
    ratingsRevealedAt: matches.ratingsRevealedAt,
    awaySquadAcceptedAt: matches.awaySquadAcceptedAt,
    cancelledAt: matches.cancelledAt,
    resultRevision: matches.resultRevision,
    resultDisputedAt: matches.resultDisputedAt,
    resultChallengeClosesAt: matches.resultChallengeClosesAt,
    resultHomeScore: matches.resultHomeScore,
    resultAwayScore: matches.resultAwayScore,
    teamAColour: matches.teamAColour,
    teamBColour: matches.teamBColour,
    homeName: squads.name,
    homeCrest: squads.crest,
    homeCrestPrimary: squads.crestPrimary,
    homeCrestSecondary: squads.crestSecondary,
  }).from(matches)
    .innerJoin(squads, eq(squads.id, matches.squadId))
    .innerJoin(venues, eq(venues.id, matches.venueId))
    .where(eq(matches.slug, slug));
  if (!row || row.cancelledAt) return null;

  const [away] = row.awaySquadId === null
    ? []
    : await db.select({
        name: squads.name,
        crest: squads.crest,
        crestPrimary: squads.crestPrimary,
        crestSecondary: squads.crestSecondary,
      }).from(squads).where(and(eq(squads.id, row.awaySquadId), isNull(squads.suspendedAt)));

  const ratingsRevealed = row.ratingsRevealedAt !== null && row.ratingsRevealedAt <= now;
  const attendanceRows = await db.select({
    userId: matchPlayers.userId,
    checkedInAt: matchPlayers.checkedInAt,
    attendance: matchPlayers.attendance,
  }).from(matchPlayers).where(eq(matchPlayers.matchId, row.id));
  const playedCount = attendanceRows.filter((player) =>
    player.checkedInAt !== null || player.attendance === "present" || player.attendance === "late").length;
  if (playedCount === 0) return null;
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
    const dayRows = candidateIds.length === 0 ? [] : await db.select({ userId: ratings.rateeId, score: ratings.overall })
      .from(ratings).where(and(eq(ratings.matchId, row.id), inArray(ratings.rateeId, candidateIds), ne(ratings.raterId, ratings.rateeId)));
    const arrivalAudits = await loadLatenessAudits(db,row.id);
    const dayRatings = new Map(candidateIds.map(userId => [userId,
      arrivalAudits.has(userId) ? arrivalAudits.get(userId)!.adjustedDayScore / 10 : resultCardDayRating(dayRows.filter(rating => rating.userId === userId).map(rating => rating.score))]));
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
      dayRating: dayRatings.get(candidate.userId) ?? null,
      ...(arrivalAudits.has(candidate.userId) ? {adjustment:ratingAdjustment(arrivalAudits.get(candidate.userId)!)} : {}),
      raterCount: candidate.raterCount,
      publiclyVisible: candidate.visibility === "public",
      hasParticipantBlock: blockedCandidates.has(candidate.userId),
    })));

    const awardRows = await db.select({
      userId: matchPlayers.userId,
      guestName: matchPlayers.guestName,
      displayName: profiles.displayName,
      nickname: profiles.nickname,
      visibility: profiles.visibility,
      suspendedAt: profiles.suspendedAt,
    }).from(matchMvpAwards)
      .innerJoin(matchPlayers, eq(matchPlayers.id, matchMvpAwards.candidateMatchPlayerId))
      .leftJoin(profiles, eq(profiles.userId, matchPlayers.userId))
      .where(eq(matchMvpAwards.matchId, row.id));
    if (awardRows.length > 0) {
      const awardUserIds = awardRows.flatMap((award) => award.userId ? [award.userId] : []);
      const awardBlocks = awardUserIds.length === 0 || participantIds.length === 0
        ? []
        : await db.select({ blockerId: userBlocks.blockerId, blockedUserId: userBlocks.blockedUserId })
            .from(userBlocks)
            .where(or(
              and(inArray(userBlocks.blockerId, awardUserIds), inArray(userBlocks.blockedUserId, participantIds)),
              and(inArray(userBlocks.blockerId, participantIds), inArray(userBlocks.blockedUserId, awardUserIds)),
            ));
      const blockedWinners = resultCardBlockedCandidateIds(awardUserIds, participantIds, awardBlocks);
      // The same public-card rules as the rating MVP: public, unsuspended, no block with a participant.
      // A guest has no profile to hide and is named as the roster names them.
      const shown = awardRows.flatMap((award): { userId: string | null; name: string }[] => {
        if (award.userId === null) return award.guestName ? [{ userId: null, name: award.guestName }] : [];
        if (award.visibility !== "public" || award.suspendedAt !== null || blockedWinners.has(award.userId)) return [];
        return [{ userId: award.userId, name: footballDisplayName({ displayName: award.displayName ?? "", nickname: award.nickname }) }];
      });
      // A vote happened, so the top rating must not stand in for it: no shown winner means no MVP line.
      const only = shown.length === 1 ? shown[0] : undefined;
      const rated = only?.userId ? candidateRows.find((candidate) => candidate.userId === only.userId) : undefined;
      mvp = shown.length === 0 ? null : {
        name: shown.map((winner) => winner.name).join(" & "),
        score: rated ? Math.round(rated.score) : null,
        dayRating: rated ? dayRatings.get(rated.userId) ?? null : null,
        ...(rated && arrivalAudits.has(rated.userId) ? {adjustment:ratingAdjustment(arrivalAudits.get(rated.userId)!)} : {}),
        raterCount: rated?.raterCount ?? 0,
        voted: true,
      };
    }
  }

  const score = resultCardScore(row, now);
  // A scored squad-only game shows its two kits as the two sides ("Black 3-1 White").
  const kitSides = score !== null && row.awaySquadId === null && row.opponentName === null;
  const card: ResultCardData = {
    id: row.id,
    title: row.title,
    status: row.status,
    home: kitSides ? { name: kitSideName(row.teamAColour), crest: null, kit: row.teamAColour } : {
      name: row.homeName,
      crest: squadCrest(row.homeCrest, row.homeCrestPrimary, row.homeCrestSecondary),
    },
    away: kitSides ? { name: kitSideName(row.teamBColour), crest: null, kit: row.teamBColour } : away ? {
      name: away.name,
      crest: squadCrest(away.crest, away.crestPrimary, away.crestSecondary),
    } : null,
    opponentName: row.opponentName,
    result: null,
    score,
    playedCount,
    ratingsRevealed,
    mvp,
  };
  return { ...card, version: resultCardVersion(card, {
    kickoffAt: row.kickoffAt.toISOString(), venueName: row.venueName, timezone: row.timezone,
    resultRevision: row.resultRevision, ratingsRevealedAt: row.ratingsRevealedAt?.toISOString() ?? null,
  }) };
}
