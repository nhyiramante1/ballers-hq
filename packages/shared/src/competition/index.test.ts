import { describe, expect, it } from 'vitest';
import type { CompetitionEntry, CompetitionFixture, MatchResult } from '../contract';
import { knockoutBracket, leagueTable, roundRobin } from './index';

const uuid = (number: number) => `00000000-0000-4000-8000-${number.toString().padStart(12, '0')}`;
const entries = (count: number): CompetitionEntry[] => Array.from({ length: count }, (_, index) => ({
  squadId: uuid(index + 1), squadName: `Squad ${index + 1}`, crest: null,
  seed: index + 1, status: 'accepted',
}));
const result = (outcome: MatchResult['outcome'], homeScore: number | null = null, awayScore: number | null = null,
  forfeitedSide: MatchResult['forfeitedSide'] = null): MatchResult => ({
  status: 'final', reportClosesAt: '2026-09-01T12:00:00.000Z', revision: 1, outcome, forfeitedSide,
  homeScore, awayScore, reportedAt: '2026-09-01T12:00:00.000Z',
  challengeClosesAt: '2026-09-04T12:00:00.000Z', disputeWindowOpen: false,
  disputedBySide: null, forfeitSuggestedFor: [],
});
const fixture = (number: number, round: number, home: number, away: number, matchResult: MatchResult | null,
  counted = true, tiebreakWinnerSquadId: string | null = null): CompetitionFixture => ({
  matchId: uuid(100 + number), slug: `fixture-${number}`, round,
  homeSquadId: uuid(home), awaySquadId: uuid(away), kickoffAt: '2026-09-05T12:00:00.000Z',
  venueName: 'Test Pitch', result: matchResult, counted, tiebreakWinnerSquadId,
});

describe('leagueTable', () => {
  it('scores settled results and gives competition positions 1, 2, 2, 4', () => {
    const table = leagueTable(entries(4), [
      fixture(1, 1, 1, 2, result('home_win', 1, 0)),
      fixture(2, 1, 1, 3, result('home_win', 1, 0)),
      fixture(3, 2, 2, 4, result('home_win', 1, 0)),
      fixture(4, 2, 3, 4, result('home_win', 1, 0)),
    ]);
    expect(table.map(row => row.squadId)).toEqual([uuid(1), uuid(2), uuid(3), uuid(4)]);
    expect(table.map(row => row.position)).toEqual([1, 2, 2, 4]);
  });

  it('counts forfeits without inventing goals and ignores pending evidence', () => {
    const table = leagueTable(entries(3), [
      fixture(1, 1, 1, 2, result('away_win', null, null, 'home')),
      fixture(2, 1, 2, 3, result(null, null, null, 'both')),
      fixture(3, 2, 3, 1, result('home_win', 9, 0), false),
    ]);
    expect(table.find(row => row.squadId === uuid(2))).toMatchObject({ won: 1, lost: 1, points: 3, goalsFor: 0 });
    expect(table.find(row => row.squadId === uuid(3))).toMatchObject({ played: 1, lost: 1, goalsFor: 0 });
  });
});

describe('roundRobin', () => {
  it.each([5, 6])('covers every pair once deterministically for %i squads', count => {
    const ids = entries(count).map(entry => entry.squadId);
    const schedule = roundRobin(ids);
    const pairs = new Set(schedule.map(item => [item.homeSquadId, item.awaySquadId].sort().join(':')));
    expect(pairs.size).toBe(count * (count - 1) / 2);
    expect(roundRobin(ids)).toEqual(schedule);
    const balances = new Map(ids.map(id => [id, 0]));
    for (const item of schedule) {
      balances.set(item.homeSquadId, balances.get(item.homeSquadId)! + 1);
      balances.set(item.awaySquadId, balances.get(item.awaySquadId)! - 1);
    }
    expect(Math.max(...[...balances.values()].map(Math.abs))).toBeLessThanOrEqual(1);
  });

  it('enforces size and uniqueness', () => {
    expect(() => roundRobin([uuid(1), uuid(2)])).toThrow('3-12');
    expect(() => roundRobin([uuid(1), uuid(1), uuid(2)])).toThrow('unique');
  });
});

describe('knockoutBracket', () => {
  it('gives top seeds byes and labels each round', () => {
    const bracket = knockoutBracket(entries(6), []);
    expect(bracket.map(round => round.name)).toEqual(['Quarter-finals', 'Semi-finals', 'Final']);
    expect(bracket[0]!.ties.filter(tie => tie.winnerSquadId !== null).map(tie => tie.winnerSquadId)).toEqual([uuid(1), uuid(2)]);
  });

  it('keeps seeded byes distinct from played first-round fixtures', () => {
    const fixtures = [
      fixture(1, 1, 4, 5, result('away_win', 0, 1)),
      fixture(2, 1, 3, 6, result('home_win', 2, 0)),
    ];

    const firstRound = knockoutBracket(entries(6), fixtures)[0]!.ties;

    expect(firstRound).toEqual([
      { home: expect.objectContaining({ squadId: uuid(1) }), away: null, matchId: null, winnerSquadId: uuid(1) },
      { home: expect.objectContaining({ squadId: uuid(4) }), away: expect.objectContaining({ squadId: uuid(5) }), matchId: uuid(101), winnerSquadId: uuid(5) },
      { home: expect.objectContaining({ squadId: uuid(2) }), away: null, matchId: null, winnerSquadId: uuid(2) },
      { home: expect.objectContaining({ squadId: uuid(3) }), away: expect.objectContaining({ squadId: uuid(6) }), matchId: uuid(102), winnerSquadId: uuid(3) },
    ]);
  });

  it('keeps every accepted squad when declined entries leave seed gaps', () => {
    const acceptedSeeds = new Set([1, 5, 7, 8]);
    const withDeclines = entries(8).map(entry => ({
      ...entry,
      status: acceptedSeeds.has(entry.seed) ? 'accepted' as const : 'declined' as const,
    }));

    const firstRound = knockoutBracket(withDeclines, [])[0]!.ties;
    const visibleSquads = firstRound.flatMap(tie => [tie.home?.squadId, tie.away?.squadId])
      .filter((squadId): squadId is string => squadId !== undefined);

    expect(new Set(visibleSquads)).toEqual(new Set([uuid(1), uuid(5), uuid(7), uuid(8)]));
  });

  it('advances counted winners and only resolves draws with a tiebreak', () => {
    const fixtures = [
      fixture(1, 1, 1, 8, result('draw', 1, 1), true, uuid(8)),
      fixture(2, 1, 4, 5, result('draw', 2, 2)),
      fixture(3, 1, 2, 7, result('home_win', 2, 0)),
      fixture(4, 1, 3, 6, result('away_win', 0, 1)),
      fixture(5, 2, 8, 5, null, false),
    ];
    const bracket = knockoutBracket(entries(8), fixtures);
    expect(bracket[0]!.ties.map(tie => tie.winnerSquadId)).toEqual([uuid(8), null, uuid(2), uuid(6)]);
    expect(bracket[1]!.ties[0]).toMatchObject({ home: { squadId: uuid(8) }, away: { squadId: uuid(5) }, matchId: uuid(105) });
  });
});
