import { describe, expect, it } from 'vitest';
import { computePlayerRating } from './index';
import { displayedPlayerBadge, earnedPlayerBadges, recruitingCredit, RECRUIT_RESTORE_POINTS } from './recruiting';

describe('recruiting credit in the overall rating window', () => {
  it('restores two overall points per recruit, capped at the actual weighted loss', () => {
    const matches = [{ score: 60, rawEngineScore: 90, raterCount: 3 }];
    const one = recruitingCredit(matches, 1);
    expect(one.baseRating).toBe(computePlayerRating(matches));
    expect(one.restored).toBe(RECRUIT_RESTORE_POINTS);
    expect(one.rating).toBe(one.baseRating + 2);
    const capped = recruitingCredit(matches, 100);
    expect(capped.rating).toBeCloseTo(computePlayerRating([{ score: 90, raterCount: 3 }]));
    expect(capped.latenessLost).toBeCloseTo(11.25);
    expect(capped.restored).toBeCloseTo(11.25); // Not the 30 points removed from this day's score.
    expect(capped.banked).toBeCloseTo(188.75);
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
