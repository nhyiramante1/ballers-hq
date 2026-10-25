import { and, eq, inArray, or } from 'drizzle-orm';
import { events, matchPlayers, matches, profiles, ratings, userBlocks, type Db } from '@campus-ball/db';
import type { MatchDetail } from '@campus-ball/shared';
import { showAsRatingCandidateToViewer, lateCandidatesHaveBeenSeen } from '@campus-ball/shared/rating';
import { loadMatchForUpdate, type DbLike } from '../match/repository';
import { ratingMembers } from './participants';
import { deriveStatus } from '../match/state';
import { ratingWindowIsOpen } from './window';

function candidateIds(payload: unknown): string[] {
  if (!payload || typeof payload !== 'object' || !('candidateUserIds' in payload) ||
      !Array.isArray(payload.candidateUserIds)) return [];
  return payload.candidateUserIds.filter((id): id is string => typeof id === 'string');
}

/** Only this authenticated, explicitly marked screen read may acknowledge the server's DTO. */
export async function recordRatingScreenSeen(db: Db, detail: MatchDetail, userId: string, now?: Date) {
  await db.transaction(async tx => {
    const loaded = await loadMatchForUpdate(tx, detail.id);
    const at = now ?? new Date();
    const [match] = await tx.select().from(matches).where(eq(matches.id, detail.id));
    const members = await ratingMembers(tx, detail.id);
    const viewer = members.find(member => member.userId === userId);
    if (!match || !viewer || match.ratingsRevealedAt || !detail.viewer.canRate || !ratingWindowIsOpen({
      status: deriveStatus(loaded.facts, loaded.players, loaded.roles, at),
      ratingsRevealAt: match.ratingsRevealAt, checkedInAt: null, attendance: 'unknown',
      activeSquadMember: true, now: at,
    })) return;
    const active = new Set(members.map(member => member.userId));
    const ids = detail.players.flatMap(player => player.showAsRatingCandidateToViewer === true &&
      player.userId && active.has(player.userId) ? [player.userId] : []);
    if (ids.length) await tx.insert(events).values({ kind: 'rating.screen.seen', matchId: detail.id,
      userId, createdAt: at, payload: { candidateUserIds: [...new Set(ids)] } });
  });
}

/** Called under the reveal's match lock: roster writes, submissions and seen receipts serialize. */
export async function lateRatingCandidatesSeen(db: DbLike, matchId: string): Promise<boolean> {
  const members = await ratingMembers(db, matchId);
  const [match] = await db.select().from(matches).where(eq(matches.id, matchId));
  if (!match) return false;
  const rows = await db.select().from(ratings).where(eq(ratings.matchId, matchId));
  const roster = await db.select().from(matchPlayers).where(eq(matchPlayers.matchId, matchId));
  const history = await db.select().from(events).where(and(eq(events.matchId, matchId),
    inArray(events.kind, ['rating.submitted', 'rating.screen.seen', 'attendance.vouched', 'attendance.present', 'attendance.late'])));
  const preferences = await db.select({ userId: profiles.userId, consent: profiles.allowCrossSquadRatings }).from(profiles)
    .where(inArray(profiles.userId, members.flatMap(member => member.userId ? [member.userId] : [])));
  const ids = members.flatMap(member => member.userId ? [member.userId] : []);
  const blocks = await db.select().from(userBlocks).where(or(inArray(userBlocks.blockerId, ids), inArray(userBlocks.blockedUserId, ids)));
  return lateCandidatesHaveBeenSeen(members.flatMap(rater => {
    const submitted = history.filter(event => event.kind === 'rating.submitted' && event.userId === rater.userId);
    const given = rows.filter(row => row.raterId === rater.userId && row.raterId !== row.rateeId);
    if (!given.length) return [];
    const firstSubmittedAt = Math.min(...submitted.map(row => row.createdAt.getTime()), ...given.map(row => row.createdAt.getTime()));
    return [{ firstSubmittedAt, candidates: members.map(candidate => {
      const player = roster.find(row => row.userId === candidate.userId);
      const arrivals = history.filter(event => ['attendance.vouched', 'attendance.present', 'attendance.late'].includes(event.kind) && event.userId === candidate.userId);
      // Arrival corrections do not introduce a new candidate. Vouch events are dated when
      // accepted, not by the (possibly backdated or later corrected) arrival on the player row.
      const attendedAt = arrivals.length ? Math.max(...arrivals.map(row => row.createdAt.getTime())) : player?.checkedInAt?.getTime() ?? -Infinity;
      const availableAt = Math.max(player?.createdAt.getTime() ?? -Infinity,
        attendedAt);
      const seen = history.filter(event => event.kind === 'rating.screen.seen' && event.userId === rater.userId &&
        candidate.userId !== null && candidateIds(event.payload).includes(candidate.userId));
      return { availableAt,
        offered: showAsRatingCandidateToViewer(rater, candidate, { windowOpen: true,
          homeSquadId: match.squadId,
          awaySquadId: match.awaySquadAcceptedAt && !match.awaySquadDeclinedAt ? match.awaySquadId : null,
          rateeAllowsCrossSquadRatings: preferences.find(row => row.userId === candidate.userId)?.consent ?? false,
          blocked: blocks.some(row => (row.blockerId === rater.userId && row.blockedUserId === candidate.userId) ||
            (row.blockerId === candidate.userId && row.blockedUserId === rater.userId)),
        }),
        rated: given.some(row => row.rateeId === candidate.userId),
        seenAt: seen.length ? Math.max(...seen.map(row => row.createdAt.getTime())) : null };
    }) }];
  }));
}
