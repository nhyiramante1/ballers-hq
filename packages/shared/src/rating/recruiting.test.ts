import { describe, expect, it } from 'vitest';
import { computePlayerRating } from './index';
import { displayedPlayerBadge, earnedPlayerBadges, recruitingCredit, RECRUIT_RESTORE_POINTS,
  recruitRewardEligible, RECRUIT_CLAWBACK_MS } from './recruiting';

it('awards immediately, matures exactly at seven days and never ignores suspension or an early exit', () => {
  const qualifiedAt = '2026-10-01T12:00:00Z';
  const start = Date.parse(qualifiedAt);
  const input = { qualifiedAt, now: new Date(start), suspended: false, hasAccount: true, hasSquad: true };
  expect(recruitRewardEligible(input)).toBe(true);
  expect(recruitRewardEligible({ ...input, hasSquad: false, now: new Date(start + RECRUIT_CLAWBACK_MS - 1) })).toBe(false);
  expect(recruitRewardEligible({ ...input, hasAccount: false, hasSquad: false, now: new Date(start + RECRUIT_CLAWBACK_MS) })).toBe(true);
  expect(recruitRewardEligible({ ...input, suspended: true, now: new Date(start + RECRUIT_CLAWBACK_MS * 2) })).toBe(false);
  expect(recruitRewardEligible({ ...input, earlyExit: true, now: new Date(start + RECRUIT_CLAWBACK_MS * 2) })).toBe(false);
});

describe('recruiting day points in the overall rating window', () => {
  it('returns two day points per recruit and computes overall with the normal weighting', () => {
    const matches = [{ score: 60, rawEngineScore: 90, raterCount: 3 }];
    const one = recruitingCredit(matches, 1);
    expect(one.baseRating).toBe(computePlayerRating(matches));
    expect(one.restored).toBe(RECRUIT_RESTORE_POINTS);
    expect(one.rating).toBeCloseTo(computePlayerRating([{ score: 60 + 2 * 49 / 80, raterCount: 3 }]));
    expect(one.overallRestored).toBeLessThan(2);
    const capped = recruitingCredit(matches, 100);
    expect(capped.rating).toBeCloseTo(computePlayerRating([{ score: 90, raterCount: 3 }]));
    expect(capped.latenessLost).toBeCloseTo(30 * 80 / 49);
    expect(capped.restored).toBeCloseTo(30 * 80 / 49);
    expect(capped.banked).toBeCloseTo(200 - 30 * 80 / 49);
  });

  it('shrinks the credit to zero when the late match rolls out of the ten-game window', () => {
    const late = { score: 60, rawEngineScore: 90, raterCount: 3 };
    const onTime = { score: 85, rawEngineScore: 85, raterCount: 3 };
    expect(recruitingCredit([late, ...Array(9).fill(onTime)], 3).restored).toBeGreaterThan(0);
    const rolled = recruitingCredit([late, ...Array(10).fill(onTime)], 3);
    expect(rolled.restored).toBe(0);
    expect(rolled.banked).toBe(6);
    expect(rolled.rating).toBe(computePlayerRating(Array(10).fill(onTime)));
  });

  it('does not let a sub-threshold game consume a window slot or provide a credit', () => {
    const late = { score: 60, rawEngineScore: 90, raterCount: 3 };
    const dormant = { score: 50, rawEngineScore: 99, raterCount: 2 };
    expect(recruitingCredit([late, ...Array(20).fill(dormant)], 2))
      .toEqual(recruitingCredit([late], 2));
    expect(recruitingCredit([dormant], 2).restored).toBe(0);
  });

  it('gives legacy reveals no inferred penalty, never boosts an on-time player, and revokes credit with the count', () => {
    expect(recruitingCredit([{ score: 80, raterCount: 3 }], 999).restored).toBe(0);
    expect(recruitingCredit([], 999).rating).toBe(80);
    const late = [{ score: 60, rawEngineScore: 90, raterCount: 3 }];
    expect(recruitingCredit(late, 0).rating).toBe(computePlayerRating(late));
    expect(recruitingCredit(late, 1).restored).toBe(2);
  });

  it('leaves the source match, attendance, timing and reliability evidence untouched', () => {
    const row = Object.freeze({ score: 70, rawEngineScore: 90, raterCount: 3,
      attendance: 'late', checkedInAt: '2026-10-24T12:22:00.000Z', showRate: 0.8, punctualityMinutes: 22 });
    const matches = Object.freeze([row]);
    const before = JSON.stringify(matches);
    recruitingCredit(matches, 3);
    expect(JSON.stringify(matches)).toBe(before);
  });

  it('allocates newest first, spills over only the penalty, and does not alter input scores', () => {
    const matches = [{ matchId: 'older', score: 80, rawEngineScore: 81.225, raterCount: 3 },
      { matchId: 'newer', score: 80, rawEngineScore: 80.6125, raterCount: 5 }];
    const value = recruitingCredit(matches, 1);
    expect(value.restoredByMatch.newer).toBeCloseTo(1);
    expect(value.restoredByMatch.older).toBeCloseTo(1);
    expect(value.rating).toBeCloseTo(computePlayerRating([{ score: 80.6125, raterCount: 3 }, { score: 80.6125, raterCount: 5 }]));
    expect(matches[0]!.score).toBe(80);
  });

  it('counts invites to the next floored rating with the real formula, and ticks down', () => {
    const matches = [{ score: 80, rawEngineScore: 90, raterCount: 3 }];
    const first = recruitingCredit(matches, 0);
    expect(first).toMatchObject({ invitesToNextRating: 3, targetRating: 81 });
    expect(recruitingCredit(matches, 1).invitesToNextRating).toBe(2);
    expect(recruitingCredit(matches, 2).invitesToNextRating).toBe(1);
    expect(Math.floor(recruitingCredit(matches, 3).rating)).toBe(81);
    const short = recruitingCredit([{ score: 80, rawEngineScore: 80.6125, raterCount: 3 }], 0);
    expect(short).toMatchObject({ invitesToNextRating: null, targetRating: null, invitesToRecoverAll: 1 });
    expect(recruitingCredit(matches, 100).invitesToRecoverAll).toBe(0);
    expect(recruitingCredit([], 0)).toMatchObject({ latenessLost: 0, invitesToNextRating: null, invitesToRecoverAll: 0 });
  });

  it.each([2, 3, 5, 10])('projects the actual next crossing with %i games and mixed rater weights', count => {
    const matches = Array.from({ length: count }, (_, i) => ({ score: 84.3,
      rawEngineScore: 84.3 + 8 * 49 / 80, raterCount: [3, 5, 12][i % 3]! }));
    const value = recruitingCredit(matches, 1);
    expect(value.invitesToNextRating).not.toBeNull();
    const n = value.invitesToNextRating!;
    expect(Math.floor(recruitingCredit(matches, 1 + n).rating)).toBeGreaterThanOrEqual(value.targetRating!);
    expect(Math.floor(recruitingCredit(matches, n).rating)).toBeLessThan(value.targetRating!);
  });

  it('preserves authoritative legacy bases and avoids phantom invites from subtraction noise', () => {
    const matches = [{ score: 85.4, rawEngineScore: 85.4 + 2 * 49 / 80, raterCount: 3 }];
    const value = recruitingCredit(matches, 1, 82.8);
    expect(value.rating).toBeCloseTo(82.8 + 2 * 49 / 80 * 0.375);
    expect(value).toMatchObject({ latenessLost: 2, restored: 2, invitesToRecoverAll: 0, invitesToNextRating: null });
  });

  it('rejects invalid budgets and impossible audit scores', () => {
    for (const count of [-1, 1.5, NaN, Infinity]) expect(() => recruitingCredit([], count)).toThrow();
    expect(() => recruitingCredit([{ score: 80, rawEngineScore: 79, raterCount: 3 }], 1)).toThrow();
    expect(() => recruitingCredit([{ score: 80, rawEngineScore: 100, raterCount: 3 }], 1)).toThrow();
  });
});

describe('one displayed achievement badge', () => {
  const founder = { qualifiedCount: 0, isFoundingMember: true, ogBadgeRevealedAt: '2026-09-20T12:00:00.000Z' };
  const both = { ...founder, qualifiedCount: 3, recruiterEarnedAt: '2026-10-24T12:00:00.000Z' };

  it('preserves OG for existing holders, including when recruiter is earned later', () => {
    expect(displayedPlayerBadge(founder)).toBe('founder');
    expect(displayedPlayerBadge(both)).toBe('founder');
  });
  it('awards Recruiter at two eligible recruits, never at one or before qualification', () => {
    expect(earnedPlayerBadges({ ...both, qualifiedCount: 1 })).toEqual(['founder']);
    expect(earnedPlayerBadges({ ...both, qualifiedCount: 2 })).toEqual(['founder', 'recruiter']);
    expect(earnedPlayerBadges({ ...both, recruiterEarnedAt: null })).toEqual(['founder']);
    expect(earnedPlayerBadges(both)).toEqual(['founder', 'recruiter']);
  });
  it('uses the first earned badge by time, with an explicit earned choice overriding it', () => {
    const recruiterFirst = { ...both, ogBadgeRevealedAt: '2026-10-25T12:00:00.000Z' };
    expect(displayedPlayerBadge(recruiterFirst)).toBe('recruiter');
    expect(displayedPlayerBadge(both, 'recruiter')).toBe('recruiter');
    expect(displayedPlayerBadge(recruiterFirst, 'founder')).toBe('founder');
  });
  it('falls back when a chosen badge is no longer earned; eligibility alone never shows OG', () => {
    expect(displayedPlayerBadge({ ...both, qualifiedCount: 1 }, 'recruiter')).toBe('founder');
    expect(displayedPlayerBadge({ qualifiedCount: 0, isFoundingMember: true, ogBadgeRevealedAt: null })).toBeNull();
    expect(displayedPlayerBadge({ qualifiedCount: 0 }, 'founder')).toBeNull();
  });
});
