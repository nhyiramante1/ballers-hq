import { inArray, or } from 'drizzle-orm';
import { matches } from '@campus-ball/db';
import { squadHeadToHead, squadResultRecord, type SquadResultRow } from '@campus-ball/shared/squad-results';
import type { SquadHeadToHead, SquadRef, SquadResultRecord } from '@campus-ball/shared';
import type { DbLike } from '../match/repository';
import { matchEndsAt } from '../match/state';

async function rowsFor(db: DbLike, squadIds: readonly string[]): Promise<SquadResultRow[]> {
  if (squadIds.length === 0) return [];
  const rows = await db.select({
    homeSquadId: matches.squadId,
    awaySquadId: matches.awaySquadId,
    opponentName: matches.opponentName,
    acceptedAt: matches.awaySquadAcceptedAt,
    declinedAt: matches.awaySquadDeclinedAt,
    cancelledAt: matches.cancelledAt,
    kickoffAt: matches.kickoffAt,
    durationMin: matches.durationMin,
    endedAt: matches.endedAt,
    outcome: matches.resultOutcome,
    forfeitedSide: matches.resultForfeitedSide,
    challengeClosesAt: matches.resultChallengeClosesAt,
    disputedAt: matches.resultDisputedAt,
    disputedBySquadId: matches.resultDisputedBySquadId,
  }).from(matches).where(or(inArray(matches.squadId, [...squadIds]), inArray(matches.awaySquadId, [...squadIds])));
  return rows.map(row => ({
    homeSquadId: row.homeSquadId,
    awaySquadId: row.awaySquadId,
    opponentName: row.opponentName,
    accepted: row.acceptedAt !== null && row.declinedAt === null,
    cancelled: row.cancelledAt !== null,
    scheduledEnd: matchEndsAt(row),
    outcome: row.outcome,
    forfeitedSide: row.forfeitedSide,
    challengeClosesAt: row.challengeClosesAt,
    disputedAt: row.disputedAt,
    disputedBySquadId: row.disputedBySquadId,
  }));
}

export async function loadSquadResultRecords(db: DbLike, squadIds: readonly string[], now = new Date()): Promise<Map<string, SquadResultRecord>> {
  const rows = await rowsFor(db, squadIds);
  return new Map(squadIds.map(id => [id, squadResultRecord(rows, id, now)]));
}

export async function loadSquadHeadToHead(db: DbLike, subjectId: string, opponent: SquadRef, now = new Date()): Promise<SquadHeadToHead> {
  return squadHeadToHead(await rowsFor(db, [subjectId, opponent.id]), subjectId, opponent, now);
}
