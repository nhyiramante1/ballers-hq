import type { MatchResult } from '@campus-ball/shared/contract';
import { describe, expect, it } from 'vitest';

import { finalMatchResultValue, matchResultDraftChanged, matchResultValue, resultDeadlineLabel, resultSideNames } from './match-result';

const result: MatchResult = {
  status: 'pending',
  reportClosesAt: '2026-09-17T11:30:00.000Z',
  revision: 4,
  outcome: 'home_win',
  forfeitedSide: null,
  homeScore: 5,
  awayScore: 1,
  reportedAt: '2026-09-14T12:00:00.000Z',
  challengeClosesAt: '2026-09-17T12:00:00.000Z',
  disputeWindowOpen: true,
  disputedBySide: null,
  forfeitSuggestedFor: [],
};
const match = { squad: { name: 'Jama Black Stars' }, awaySquad: { name: 'Unatletico Madrid' }, result };

describe('match result presentation', () => {
  it('writes the settled scoreline in fixture order', () => {
    expect(matchResultValue(match)).toBe('Jama Black Stars 5-1 Unatletico Madrid');
    expect(finalMatchResultValue(match)).toBeNull();
    expect(finalMatchResultValue({ ...match, result: { ...result, status: 'final' } }))
      .toBe('Jama Black Stars 5-1 Unatletico Madrid');
  });

  it('formats the challenge deadline without seconds', () => {
    const label = resultDeadlineLabel('2026-09-17T12:21:47.000Z');
    expect(label).toMatch(/Thu/);
    expect(label).not.toMatch(/:47/);
  });

  it('does not offer a primary save until a saved draft changes', () => {
    const unchanged = {
      kind: 'score' as const, outcome: 'home_win' as const, forfeitedSide: 'away' as const,
      homeScore: 5, awayScore: 1,
    };
    expect(matchResultDraftChanged(result, unchanged)).toBe(false);
    expect(matchResultDraftChanged(result, { ...unchanged, awayScore: 2 })).toBe(true);
    expect(matchResultDraftChanged(result, { ...unchanged, kind: 'outcome' })).toBe(true);
  });
});

describe('squad-only game sides (owner, 2026-10-18)', () => {
  const base = { squad: { name: 'Jama Black Stars' }, awaySquad: null, opponentName: null };
  it('names the two sides by kit, or Team A and Team B without a lineup', () => {
    expect(resultSideNames({ ...base, lineup: { teamColours: { a: 'black', b: 'white' } } })).toEqual({ home: 'Black', away: 'White' });
    expect(resultSideNames(base)).toEqual({ home: 'Team A', away: 'Team B' });
    expect(resultSideNames({ ...base, opponentName: 'Caucasian Invasion' })).toEqual({ home: 'Jama Black Stars', away: 'Caucasian Invasion' });
  });
  it('reads a squad-only score as Black 3-1 White', () => {
    expect(matchResultValue({ ...base, lineup: { teamColours: { a: 'black', b: 'white' } },
      result: { status: 'final', outcome: 'home_win', homeScore: 3, awayScore: 1, forfeitedSide: null } as never })).toBe('Black 3-1 White');
  });
});
