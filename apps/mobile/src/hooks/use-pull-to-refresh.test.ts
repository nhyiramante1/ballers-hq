import { describe, expect, it } from 'vitest';

import { PULL_TO_REFRESH_DISTANCE, pullStage } from './use-pull-to-refresh';

describe('deliberate pull-to-refresh (owner, 2026-09-29)', () => {
  it('ignores a small accidental overscroll', () => {
    expect(pullStage(0, false)).toBe('idle');
    expect(pullStage(-10, false)).toBe('idle');
  });

  it('says to pull further until well past the usual iOS distance', () => {
    expect(pullStage(-60, false)).toBe('pulling');
    expect(pullStage(-(PULL_TO_REFRESH_DISTANCE - 1), false)).toBe('pulling');
    expect(PULL_TO_REFRESH_DISTANCE).toBeGreaterThanOrEqual(120);
  });

  it('arms only past the line, and shows refreshing whatever the offset while it runs', () => {
    expect(pullStage(-PULL_TO_REFRESH_DISTANCE, false)).toBe('armed');
    expect(pullStage(-200, false)).toBe('armed');
    expect(pullStage(0, true)).toBe('refreshing');
  });
});
