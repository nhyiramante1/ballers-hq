import { loadLatenessAudits } from "../rating/lateness";
import { dayRatingPreferences } from '../profile/day-rating';
import { and, asc, countDistinct, desc, eq, gte, inArray, isNotNull, isNull, lt, ne, or } from "drizzle-orm";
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
import { engineScoreToRatingStars, formatRating100, LEGACY_DAY_RATING_AVERAGING, matchRatingMean, ratingAdjustment, type RatingAdjustment } from "@campus-ball/shared/rating";
import { squadCrest } from "@campus-ball/shared/squad";
import { resultCardVersion } from "./result-card-version";
import { selectResultCardHeadline, type HeadlineFacts, type RatingHighlight } from './result-card-headlines';

export type ResultCardMvpCandidate = {
  showDayRating?: boolean;
  side?: 'home' | 'away' | null;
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
  side?: 'home' | 'away' | null;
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
  /** The owning squad remains visible when home/away represent two internal kits. */
  squad?: ResultCardSquad;
  headline?: ReturnType<typeof selectResultCardHeadline>;
  headlineOrdinal?: number;
  ratingHighlight?: RatingHighlight | null;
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
    ? { name: winner.name, score: winner.showDayRating === false ? null : Math.round(winner.score), raterCount: winner.raterCount, voted: false,
      ...(winner.showDayRating === false ? { dayRating: null } : winner.dayRating !== undefined ? { dayRating: winner.dayRating } : {}),
      ...(winner.side ? { side: winner.side } : {}),
      ...(winner.showDayRating !== false && winner.adjustment ? { adjustment: winner.adjustment } : {}) }
    : null;
}

export function resultCardDayRating(scores: readonly number[]): number | null {
  if (scores.length < MIN_RATERS_TO_APPLY) return null;
  // Callers prefer the recorded audit; only a reveal from before #328 reaches this, so the plain mean.
  const average = matchRatingMean(scores.map(engineScoreToRatingStars), LEGACY_DAY_RATING_AVERAGING, 'stars');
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

export function resultCardHeadline(args: HeadlineFacts): string {
  return selectResultCardHeadline(args).text;
}

export function headlineForCard(card: ResultCardData, venueName: string) {
  return card.headline ?? selectResultCardHeadline({ matchId: card.id, venueName, title: card.title,
    homeName: card.home.name, awayName: card.away?.name ?? card.opponentName, result: card.result, score: card.score,
    attendance: card.playedCount, mvp: card.mvp, ratingsRevealed: card.ratingsRevealed,
    ratingHighlight: card.ratingHighlight, ordinal: card.headlineOrdinal,
    offAppOpponent: card.away === null && card.opponentName !== null });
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
    squadId: matches.squadId,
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
    resultOutcome: matches.resultOutcome,
    resultForfeitedSide: matches.resultForfeitedSide,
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
    team: matchPlayers.team,
    squadId: matchPlayers.squadId,
  }).from(matchPlayers).where(eq(matchPlayers.matchId, row.id));
  const playedCount = attendanceRows.filter((player) =>
    player.checkedInAt !== null || player.attendance === "present" || player.attendance === "late").length;
  if (playedCount === 0) return null;
  let mvp: ResultCardMvp | null = null;
  let ratingHighlight: RatingHighlight | null = null;
  const sideFor = (player: typeof attendanceRows[number] | undefined): 'home' | 'away' | null => {
    if (row.awaySquadId) return player?.squadId === row.squadId ? 'home' : player?.squadId === row.awaySquadId ? 'away' : null;
    if (row.opponentName) return player ? 'home' : null;
    return player?.team === 'a' ? 'home' : player?.team === 'b' ? 'away' : null;
  };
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
      before: ratingHistory.before,
      after: ratingHistory.after,
    }).from(ratingHistory)
      .innerJoin(profiles, eq(profiles.userId, ratingHistory.userId))
      .where(and(
        eq(ratingHistory.matchId, row.id),
        gte(ratingHistory.raterCount, MIN_RATERS_TO_APPLY),
        isNull(profiles.suspendedAt),
      ))
      .orderBy(desc(ratingHistory.matchScore), desc(ratingHistory.raterCount), asc(profiles.displayName));
    const candidateIds = candidateRows.map((candidate) => candidate.userId);
    const preferences = await dayRatingPreferences(db, candidateIds);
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
      showDayRating: preferences.get(candidate.userId) !== false,
      name: footballDisplayName({ displayName: candidate.displayName, nickname: candidate.nickname }),
      score: candidate.score,
      side: sideFor(attendanceRows.find(player => player.userId === candidate.userId)),
      dayRating: dayRatings.get(candidate.userId) ?? null,
      ...(arrivalAudits.has(candidate.userId) ? {adjustment:ratingAdjustment(arrivalAudits.get(candidate.userId)!)} : {}),
      raterCount: candidate.raterCount,
      publiclyVisible: candidate.visibility === "public",
      hasParticipantBlock: blockedCandidates.has(candidate.userId),
    })));
    // Only already-public, threshold-qualified and unblocked facts may become copy.
    const publicCandidate = (candidate: typeof candidateRows[number]) => preferences.get(candidate.userId) !== false && candidate.visibility === 'public' && !blockedCandidates.has(candidate.userId);
    const rising = candidateRows.filter(publicCandidate).filter(candidate => Math.floor(candidate.after - candidate.before) >= 5)
      .sort((a, b) => (b.after - b.before) - (a.after - a.before) || a.userId.localeCompare(b.userId))[0];
    if (rising) ratingHighlight = { kind: 'rise', subject: footballDisplayName({ displayName: rising.displayName, nickname: rising.nickname }), points: Math.floor(rising.after - rising.before) };
    const top = candidateRows.slice(0, 3);
    const topSide = top[0] ? sideFor(attendanceRows.find(player => player.userId === top[0]!.userId)) : null;
    if (top.length === 3 && topSide && top.every(candidate => publicCandidate(candidate) && sideFor(attendanceRows.find(player => player.userId === candidate.userId)) === topSide) &&
        (!candidateRows[3] || candidateRows[2]!.score > candidateRows[3]!.score)) {
      ratingHighlight = { kind: 'sweep', subject: row.awaySquadId ? (topSide === 'home' ? row.homeName : away?.name ?? 'Visitors')
        : row.opponentName ? row.homeName : kitSideName(topSide === 'home' ? row.teamAColour : row.teamBColour) };
    }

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
        score: rated && preferences.get(rated.userId) !== false ? Math.round(rated.score) : null,
        dayRating: rated && preferences.get(rated.userId) !== false ? dayRatings.get(rated.userId) ?? null : null,
        ...(rated && preferences.get(rated.userId) !== false && arrivalAudits.has(rated.userId) ? {adjustment:ratingAdjustment(arrivalAudits.get(rated.userId)!)} : {}),
        raterCount: rated?.raterCount ?? 0,
        voted: true,
        ...(only?.userId ? { side: sideFor(attendanceRows.find(player => player.userId === only.userId)) } : {}),
      };
    }
  }

  const score = resultCardScore(row, now);
  const [history] = await db.select({ count: countDistinct(matches.id) }).from(matches)
    .innerJoin(matchPlayers, eq(matchPlayers.matchId, matches.id)).where(and(eq(matches.squadId, row.squadId), isNull(matches.cancelledAt),
      or(isNotNull(matchPlayers.checkedInAt), inArray(matchPlayers.attendance, ['present', 'late'])),
      or(lt(matches.kickoffAt, row.kickoffAt), and(eq(matches.kickoffAt, row.kickoffAt), lt(matches.id, row.id)))));
  // A scored squad-only game shows its two kits as the two sides ("Black 3-1 White").
  const kitSides = score !== null && row.awaySquadId === null && row.opponentName === null;
  const card: ResultCardData = {
    squad: { name: row.homeName, crest: squadCrest(row.homeCrest, row.homeCrestPrimary, row.homeCrestSecondary) },
    id: row.id,
    headlineOrdinal: history?.count ?? 0,
    ratingHighlight,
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
    result: row.resultForfeitedSide && row.resultForfeitedSide !== 'both' && row.resultRevision > 0 && !row.resultDisputedAt &&
      row.resultChallengeClosesAt !== null && row.resultChallengeClosesAt <= now && (!row.awaySquadId || row.awaySquadAcceptedAt !== null)
      ? { status: 'final', outcome: row.resultOutcome, forfeitedSide: row.resultForfeitedSide, homeScore: null, awayScore: null } : null,
    score,
    playedCount,
    ratingsRevealed,
    mvp,
  };
  card.headline = headlineForCard(card, row.venueName);
  return { ...card, version: resultCardVersion(card, {
    kickoffAt: row.kickoffAt.toISOString(), venueName: row.venueName, timezone: row.timezone,
    resultRevision: row.resultRevision, ratingsRevealedAt: row.ratingsRevealedAt?.toISOString() ?? null,
  }) };
}
