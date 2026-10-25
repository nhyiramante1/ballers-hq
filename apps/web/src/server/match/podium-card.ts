import { loadLatenessAudits } from "../rating/lateness";
import { z } from 'zod';
import { ratingAdjustmentSchema } from '@campus-ball/shared/rating';
import type { DbLike } from './repository';
import { createHash } from 'node:crypto';
import { and, eq, inArray, ne, or } from 'drizzle-orm';
import { events, matchMvpAwards, matchMvpVotes, matchPlayers, matches, profiles, ratings, squads, userBlocks, venues } from '@campus-ball/db';
import { MIN_MVP_BALLOTS, MIN_RATERS_TO_APPLY, type TeamColour } from '@campus-ball/shared';
import { mvpContestKey } from '@campus-ball/shared/mvp';
import { displayRating, engineScoreToRatingStars, LEGACY_DAY_RATING_AVERAGING, matchRatingMean, ratingAdjustment, type RatingAdjustment } from '@campus-ball/shared/rating';
import { footballDisplayName } from '@campus-ball/shared/player-name';
import { resultCardBlockedCandidateIds, resultCardScore, type ResultCardScore } from './result-card';
import { hasMatchAttendance } from './played';
import { dayRatingPreferences } from '../profile/day-rating';
import { loadRecruiting } from '../profile/recruiting';
import { MIN_PODIUM_VOTES, PODIUM_VOTE_MINIMUM_RULE, recordedPodiumRule, type PodiumRule } from './podium-rule';

export type PodiumCandidate = {
  showDayRating?: boolean;
  nickname?: string | null;
  id: string;
  name: string;
  number: number | null;
  colour: TeamColour;
  dayRating: number | null;
  adjustment?: RatingAdjustment;
  currentRating: number | null;
  raterCount: number;
  votes: number;
  visible: boolean;
};
export type PodiumPlayer = Pick<PodiumCandidate, 'id' | 'name' | 'nickname' | 'number' | 'colour' | 'dayRating' | 'currentRating' | 'adjustment'> & {
  ratingHidden?: boolean;
  rank: number;
  source: 'MVP vote' | 'Top rated';
};
export type PodiumCardData = {
  matchId: string;
  version: string;
  title: string;
  matchup: string;
  kickoffAt: string;
  timezone: string;
  venue: string;
  score: ResultCardScore | null;
  source: 'MVP vote' | 'Top rated';
  players: PodiumPlayer[];
};

export const FROZEN_PODIUM_SCORES_KIND = 'rating.recommit.podium_frozen';
const frozenScoresSchema = z.array(z.object({ id: z.string(), dayRating: z.number().nullable(),
  currentRating: z.number().nullable(), adjustment: ratingAdjustmentSchema.optional() }));
export type FrozenPodiumScores = z.infer<typeof frozenScoresSchema>;

/**
 * Votes lead; qualifying day ratings fill only the remaining places, each labelled by source.
 *
 * **`rule` is the one the match's reveal recorded (#367, owner Sat 2026-10-24).** Under
 * `PODIUM_VOTE_MINIMUM_RULE` a player is placed by voting only with `MIN_PODIUM_VOTES` or more, and
 * equal votes are broken by day rating — a higher rating ranks above. `'legacy'` is every podium
 * revealed before that: any vote places a player and equal votes share a rank in id order. Those
 * podiums are already out and mean something to people, so they are kept exactly as they were.
 */
export function selectPodiumPlayers(candidates: readonly PodiumCandidate[], awarded: boolean, rule: PodiumRule = 'legacy'): Pick<PodiumCardData, 'source' | 'players'> {
  const minimum = rule === PODIUM_VOTE_MINIMUM_RULE;
  // A sub-quorum aggregate is not a day rating and must not decide a public vote tie.
  const rating = (player: PodiumCandidate) => player.raterCount >= MIN_RATERS_TO_APPLY
    ? player.dayRating ?? -Infinity : -Infinity;
  const voted = awarded ? [...candidates].filter(player => player.votes >= (minimum ? MIN_PODIUM_VOTES : 1))
    .sort((a, b) => b.votes - a.votes || (minimum ? rating(b) - rating(a) : 0) || a.id.localeCompare(b.id)).slice(0, 3) : [];
  const source = (minimum ? voted.length > 0 : awarded) ? 'MVP vote' : 'Top rated';
  const placed = new Set(voted.map(player => player.id));
  const rated = [...candidates].filter(player => player.visible && !placed.has(player.id) &&
    player.raterCount >= MIN_RATERS_TO_APPLY && player.dayRating !== null)
    .sort((a, b) => b.dayRating! - a.dayRating! || a.id.localeCompare(b.id))
    .slice(0, 3 - voted.length);
  const project = (ordered: PodiumCandidate[], kind: PodiumPlayer['source'], offset: number): PodiumPlayer[] => {
    let rank = offset;
    const value = (player: PodiumCandidate) => kind === 'MVP vote' ? player.votes : player.dayRating!;
    // Under the vote minimum, equal votes are not a joint place unless the day ratings are equal too.
    const level = (a: PodiumCandidate, b: PodiumCandidate) => value(a) === value(b) &&
      !(minimum && kind === 'MVP vote' && rating(a) !== rating(b));
    return ordered.map((player, index) => {
      if (index === 0 || !level(player, ordered[index - 1]!)) rank = offset + index + 1;
      return { id: player.id, name: player.name, number: player.number, colour: player.colour,
        dayRating: player.showDayRating !== false && player.raterCount >= MIN_RATERS_TO_APPLY ? player.dayRating : null,
        currentRating: player.currentRating, rank, source: kind, visible: player.visible,
        ...(player.showDayRating === false ? { ratingHidden: true } : {}),
        ...(player.showDayRating !== false && player.raterCount >= MIN_RATERS_TO_APPLY && player.adjustment ? {adjustment:player.adjustment} : {}),
        ...(player.nickname ? { nickname: player.nickname } : {}) };
    }).filter(player => player.visible).map(({ visible: _visible, ...player }) => player);
  };
  // Hidden vote places stay reserved: filling never promotes a runner-up or fabricates a new MVP.
  return { source, players: [...project(voted, 'MVP vote', 0), ...project(rated, 'Top rated', voted.length)] };
}

/** The public render DTO alone defines the version; private ballots and individual ratings never enter it. */
export function podiumCardVersion(card: Omit<PodiumCardData, 'version'>): string {
  return `pd7-${createHash('sha256').update(JSON.stringify(card)).digest('hex')}`;
}

async function buildPodiumCardData(db: DbLike, slug: string, now = new Date(),
  captureScores?: (scores: FrozenPodiumScores) => void): Promise<PodiumCardData | null> {
  const [base] = await db.select({ match: matches, squadName: squads.name, suspendedAt: squads.suspendedAt, timezone: squads.timezone, venue: venues.name })
    .from(matches).innerJoin(squads, eq(squads.id, matches.squadId)).innerJoin(venues, eq(venues.id, matches.venueId))
    .where(eq(matches.slug, slug));
  // The persisted reveal marker, not a scheduled timestamp or request parameter, is the privacy gate.
  if (!base || (base.suspendedAt !== null && !captureScores) || base.match.ratingsRevealedAt === null || base.match.ratingsRevealedAt > now || base.match.cancelledAt !== null ||
      !['completed', 'settled'].includes(base.match.status)) return null;
  const match = base.match;
  if (!await hasMatchAttendance(db, match.id)) return null;
  const [away] = match.awaySquadId === null ? [] : await db.select({ name: squads.name, suspendedAt: squads.suspendedAt })
    .from(squads).where(eq(squads.id, match.awaySquadId));
  if (match.awaySquadId !== null && match.awaySquadAcceptedAt !== null && (!away || (away.suspendedAt !== null && !captureScores))) return null;

  const roster = await db.select({ player: matchPlayers, profile: profiles }).from(matchPlayers)
    .leftJoin(profiles, eq(profiles.userId, matchPlayers.userId)).where(eq(matchPlayers.matchId, match.id));
  const participantIds = roster.flatMap(row => row.player.userId ? [row.player.userId] : []);
  const [given, votes, awards, blocks] = await Promise.all([
    db.select({ userId: ratings.rateeId, overall: ratings.overall }).from(ratings).where(and(eq(ratings.matchId, match.id), ne(ratings.raterId, ratings.rateeId))),
    db.select({ voterId: matchMvpVotes.voterId, candidateId: matchMvpVotes.candidateMatchPlayerId }).from(matchMvpVotes).where(eq(matchMvpVotes.matchId, match.id)),
    db.select({ candidateId: matchMvpAwards.candidateMatchPlayerId }).from(matchMvpAwards).where(eq(matchMvpAwards.matchId, match.id)),
    participantIds.length === 0 ? [] : db.select({ blockerId: userBlocks.blockerId, blockedUserId: userBlocks.blockedUserId })
      .from(userBlocks).where(or(inArray(userBlocks.blockerId, participantIds), inArray(userBlocks.blockedUserId, participantIds))),
  ]);
  const blocked = resultCardBlockedCandidateIds(participantIds, participantIds, blocks);
  const byId = new Map(roster.map(row => [row.player.id, row.player]));
  const byUser = new Map(roster.flatMap(row => row.player.userId ? [[row.player.userId, row.player] as const] : []));
  const context = { homeSquadId: match.squadId,
    awaySquadId: match.awaySquadAcceptedAt !== null && match.awaySquadDeclinedAt === null ? match.awaySquadId : null };
  // Mirror settlement's persisted per-side contest grouping; do not reinterpret accepted ballots.
  const valid = votes.filter(vote => {
    const voter = byUser.get(vote.voterId), candidate = byId.get(vote.candidateId);
    return voter && candidate && candidate.userId !== vote.voterId && mvpContestKey(voter, context) !== null &&
      mvpContestKey(voter, context) === mvpContestKey(candidate, context);
  });
  const awardedContests = new Set(awards.flatMap(award => {
    const candidate = byId.get(award.candidateId);
    if (!candidate) return [];
    const contest = mvpContestKey(candidate, context);
    return contest !== null && valid.filter(vote => mvpContestKey(byId.get(vote.candidateId)!, context) === contest).length >= MIN_MVP_BALLOTS
      ? [contest] : [];
  }));
  const arrivalAudits = await loadLatenessAudits(db,match.id);
  const preferences = await dayRatingPreferences(db, participantIds);
  const recruiting = await loadRecruiting(db, participantIds);
  const [frozenRow] = await db.select({ payload: events.payload }).from(events)
    .where(and(eq(events.matchId, match.id), eq(events.kind, FROZEN_PODIUM_SCORES_KIND)));
  const frozen = frozenScoresSchema.safeParse(frozenRow?.payload);
  const frozenById = new Map((frozen.success ? frozen.data : []).map(row => [row.id, row]));
  const candidates: PodiumCandidate[] = roster.map(({ player, profile }) => {
    const received = given.filter(rating => rating.userId === player.userId);
    // Same conversion and averaging order as receivedRatingResult and the app's /10 view.
    // A recorded reveal supplies `audit` below; only a reveal from before #328 falls back, to its plain mean.
    const averageStars = received.length ? Math.round(matchRatingMean(received.map(rating => engineScoreToRatingStars(rating.overall)), LEGACY_DAY_RATING_AVERAGING, 'stars') * 10) / 10 : null;
    const contest = mvpContestKey(player, context);
    const audit = player.userId ? arrivalAudits.get(player.userId) : undefined;
    return {
      id: player.id,
      showDayRating: player.userId ? preferences.get(player.userId) !== false : true,
      nickname: profile?.nickname ?? null,
      name: player.userId === null ? player.guestName ?? 'Guest' : footballDisplayName({ displayName: profile?.displayName ?? 'Player', nickname: profile?.nickname ?? null }),
      number: player.userId === null ? player.guestJerseyNo : profile?.jerseyNo ?? null,
      colour: player.team === 'a' ? match.teamAColour : player.team === 'b' ? match.teamBColour : 'black',
      dayRating: audit ? audit.adjustedDayScore / 10 : averageStars === null ? null : Math.round(averageStars * 20) / 10,
      ...(audit ? {adjustment:ratingAdjustment(audit)} : {}),
      currentRating: profile ? displayRating(recruiting.get(profile.userId)?.rating ?? profile.rating) : null,
      raterCount: received.length,
      votes: contest !== null && awardedContests.has(contest) ? valid.filter(vote => vote.candidateId === player.id).length : 0,
      // Only numerical inputs freeze. Names, privacy, moderation, blocks and participation remain live.
      ...frozenById.get(player.id),
      visible: player.isVerified && (player.checkedInAt !== null || player.attendance === 'present' || player.attendance === 'late') &&
        (player.userId === null ? player.guestName !== null : profile !== null && profile.visibility === 'public' && profile.suspendedAt === null && !blocked.has(player.userId)),
    };
  });
  captureScores?.(candidates.map(({ id, dayRating, currentRating, adjustment }) =>
    ({ id, dayRating, currentRating, ...(adjustment ? { adjustment } : {}) })));
  const [revealed] = await db.select({ payload: events.payload }).from(events)
    .where(and(eq(events.matchId, match.id), eq(events.kind, 'ratings.revealed')));
  const selected = selectPodiumPlayers(candidates, awardedContests.size > 0, recordedPodiumRule(revealed?.payload));
  const opponent = match.awaySquadAcceptedAt !== null ? away?.name : match.opponentName;
  const matchup = opponent ? `${base.squadName} v ${opponent}` : base.squadName;
  const card: Omit<PodiumCardData, 'version'> = {
    matchId: match.id,
    title: match.title ?? matchup, matchup, kickoffAt: match.kickoffAt.toISOString(), timezone: base.timezone,
    venue: base.venue, score: resultCardScore(match, now), ...selected,
  };
  return { ...card, version: podiumCardVersion(card) };
}

/** Public projection always retains the normal moderation/privacy gates. */
export function loadPodiumCardData(db: DbLike, slug: string, now = new Date()): Promise<PodiumCardData | null> {
  return buildPodiumCardData(db, slug, now);
}

/** Private owner maintenance: numerical inputs only, including temporarily moderated matches.
 * Never returns the public card or a participant's identity to a route. */
export async function capturePodiumScoresForRepair(db: DbLike, slug: string, now: Date): Promise<FrozenPodiumScores | undefined> {
  let captured: FrozenPodiumScores | undefined;
  await buildPodiumCardData(db, slug, now, scores => { captured = scores; });
  return captured;
}
