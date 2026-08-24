import { describe, expect, it } from 'vitest';

import { showsFoundingBadge } from './founding-member';

describe('showsFoundingBadge — CV-110', () => {
  it('draws the badge only when the server says the player is a founding member', () => {
    expect(showsFoundingBadge({ isFoundingMember: true })).toBe(true);
    expect(showsFoundingBadge({ isFoundingMember: false })).toBe(false);
  });

  /**
   * **The case that decides the rollout.** Until the contract amendment ships, every profile the
   * app holds is missing this field entirely — and an older app will keep receiving payloads from
   * a newer server and vice versa. Absent must mean "no badge", never "unknown, so draw one":
   * a badge that appears on everybody the day the field arrives is worse than one that appears on
   * nobody, because the first is wrong about people and the second is merely late.
   */
  it('treats an absent field as not a founding member, not as unknown', () => {
    expect(showsFoundingBadge({})).toBe(false);
    expect(showsFoundingBadge({ isFoundingMember: null })).toBe(false);
  });

  it('survives a missing player rather than throwing while a screen is still loading', () => {
    // Every screen that draws this holds `player` as `T | null` during its first render.
    expect(showsFoundingBadge(null)).toBe(false);
    expect(showsFoundingBadge(undefined)).toBe(false);
  });

  /**
   * Truth, not truthiness. A server that ever sent a string — `"true"`, or worse `"false"` —
   * would light the badge for everyone under a loose check, and `"false"` is the payload most
   * likely to arrive from a mis-serialised boolean.
   */
  it('refuses a truthy non-boolean', () => {
    expect(showsFoundingBadge({ isFoundingMember: 'true' as unknown as boolean })).toBe(false);
    expect(showsFoundingBadge({ isFoundingMember: 1 as unknown as boolean })).toBe(false);
  });
});
