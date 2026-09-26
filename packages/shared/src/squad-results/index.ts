import type { SquadHeadToHead, SquadRef, SquadResultRecord } from '../contract';

export type SquadResultRow = {
  homeSquadId: string;
  awaySquadId: string | null;
  opponentName?: string | null;
  accepted: boolean;
  cancelled: boolean;
  scheduledEnd: Date;
  outcome: 'home_win' | 'draw' | 'away_win' | null;
  forfeitedSide: 'home' | 'away' | 'both' | null;
  challengeClosesAt: Date | null;
  disputedAt: Date | null;
  disputedBySquadId: string | null;
};

const empty = (): SquadResultRecord => ({ wins: 0, draws: 0, losses: 0, disputesRaised: 0, unreportedAsHome: 0 });

/** The settled-result boundary shared by records, tables and brackets. */
export function isCountedSquadResult(row: SquadResultRow, now: Date): boolean {
  return row.accepted && !row.cancelled && row.awaySquadId !== null && !row.opponentName &&
    row.disputedAt === null && row.challengeClosesAt !== null && now >= row.challengeClosesAt &&
    (row.outcome !== null || row.forfeitedSide === 'both');
}

export function squadResultRecord(rows: readonly SquadResultRow[], subjectId: string, now: Date): SquadResultRecord {
  const record = empty();
  for (const row of rows) {
    if (!row.accepted || row.cancelled || row.awaySquadId === null || row.opponentName) continue;
    const home = row.homeSquadId === subjectId;
    const away = row.awaySquadId === subjectId;
    if (!home && !away) continue;
    if (row.disputedAt !== null && row.disputedBySquadId === subjectId) record.disputesRaised += 1;
    if (row.forfeitedSide === 'both') {
      if (isCountedSquadResult(row, now)) {
        record.losses += 1;
      }
      continue;
    }
    if (row.outcome === null) {
      if (home && now >= new Date(row.scheduledEnd.getTime() + 72 * 60 * 60_000)) record.unreportedAsHome += 1;
      continue;
    }
    if (!isCountedSquadResult(row, now)) continue;
    if (row.outcome === 'draw') record.draws += 1;
    else if ((row.outcome === 'home_win') === home) record.wins += 1;
    else record.losses += 1;
  }
  return record;
}

export function squadHeadToHead(
  rows: readonly SquadResultRow[], subjectId: string, opponent: SquadRef, now: Date,
): SquadHeadToHead {
  const pair = rows.filter(row =>
    (row.homeSquadId === subjectId && row.awaySquadId === opponent.id) ||
    (row.homeSquadId === opponent.id && row.awaySquadId === subjectId));
  const subject = squadResultRecord(pair, subjectId, now);
  const other = squadResultRecord(pair, opponent.id, now);
  return {
    opponent,
    wins: subject.wins,
    draws: subject.draws,
    losses: subject.losses,
    disputesRaisedBySubject: subject.disputesRaised,
    disputesRaisedByOpponent: other.disputesRaised,
    unreportedBySubject: subject.unreportedAsHome,
    unreportedByOpponent: other.unreportedAsHome,
  };
}
