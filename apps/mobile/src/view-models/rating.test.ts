import { describe, expect, it } from 'vitest';
import type { MatchDetail, MatchPlayer } from '@campus-ball/shared/contract';

import { canRateMatch, rateableTeammates, starRefusal } from './rating';

const player = (overrides: Partial<MatchPlayer> & { id: string }): MatchPlayer =>
  ({
    userId: `user-${overrides.id}`,
    displayName: overrides.id,
    checkedInAt: '2026-08-16T19:00:00.000Z',
    ...overrides,
  } as unknown as MatchPlayer);

const detail = (players: MatchPlayer[], canRate = true): MatchDetail =>
  ({ players, viewer: { canRate } } as unknown as MatchDetail);

describe('canRateMatch', () => {
  /**
   * The server computes this from the window being open and the viewer having checked in —
   * neither visible from here. A second opinion would be a copy that can disagree.
   */
  it('defers to the server rather than re-deriving', () => {
    expect(canRateMatch(detail([], true))).toBe(true);
    expect(canRateMatch(detail([], false))).toBe(false);
  });
});

describe('rateableTeammates', () => {
  it('offers the checked-in members who are not you', () => {
    const list = rateableTeammates(
      detail([player({ id: 'a' }), player({ id: 'b' })]),
      'user-a',
    );

    expect(list.map((p) => p.id)).toEqual(['b']);
  });

  /** Attendance is what makes a rating about a game somebody actually played. */
  it('excludes anybody who did not check in', () => {
    const list = rateableTeammates(
      detail([player({ id: 'here' }), player({ id: 'absent', checkedInAt: null })]),
      'user-me',
    );

    expect(list.map((p) => p.id)).toEqual(['here']);
  });

  /** Guests and host-added players have no account to carry a rating. */
  it('excludes players with no account', () => {
    const list = rateableTeammates(
      detail([player({ id: 'member' }), player({ id: 'guest', userId: null })]),
      'user-me',
    );

    expect(list.map((p) => p.id)).toEqual(['member']);
  });

  /**
   * `ratePlayer` refuses this, so offering it would be an invitation to a refusal. Asserted
   * separately from the general case because self-exclusion is the one that looks redundant
   * and gets removed.
   */
  it('never offers you yourself', () => {
    const list = rateableTeammates(detail([player({ id: 'me' })]), 'user-me');

    expect(list).toEqual([]);
  });

  /**
   * The case the screen has to have copy for: you checked in and nobody else did. Returning a
   * list rather than filtering inside the component is what makes this assertable at all.
   */
  it('returns nothing when you were the only one who checked in', () => {
    const list = rateableTeammates(
      detail([player({ id: 'me' }), player({ id: 'ghost', checkedInAt: null })]),
      'user-me',
    );

    expect(list).toEqual([]);
  });
});

describe('starRefusal', () => {
  it('accepts the whole stars the control offers', () => {
    for (const stars of [1, 2, 3, 4, 5]) expect(starRefusal(stars)).toBeNull();
  });

  it('accepts a tenth, which the contract allows even though this control cannot produce one', () => {
    expect(starRefusal(3.5)).toBeNull();
  });

  it('refuses values outside the scale', () => {
    expect(starRefusal(0)).not.toBeNull();
    expect(starRefusal(5.1)).not.toBeNull();
  });

  /** `multipleOf(0.1)` on the contract. Asserted because floating point makes it easy to break. */
  it('refuses a precision the server would reject', () => {
    expect(starRefusal(3.25)).toBe('Ratings go in tenths of a star.');
  });

  it('refuses a missing value rather than sending NaN', () => {
    expect(starRefusal(Number.NaN)).toBe('Pick a rating.');
  });
});
