import type { MatchResult } from '@campus-ball/shared/contract';
import { describe, expect, it } from 'vitest';

import { finalMatchResultValue, matchResultDraftChanged, matchResultValue, resultDeadlineLabel } from './match-result';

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
