import { describe, expect, it } from 'vitest';

import { createRefreshTracker } from './use-match-refresh';

describe('match refresh tracking', () => {
  it('blocks only until the first accepted load produces data', () => {
    const tracker = createRefreshTracker();
    const first = tracker.begin();

    expect(first.initial).toBe(true);
    expect(tracker.markLoaded(first)).toBe(true);
    expect(tracker.begin().initial).toBe(false);
  });

  it('keeps a failed initial request in initial-load mode', () => {
    const tracker = createRefreshTracker();

    tracker.begin();

    expect(tracker.begin().initial).toBe(true);
  });

  it('rejects a slower result after a newer request starts', () => {
    const tracker = createRefreshTracker();
    const slower = tracker.begin();
    const newer = tracker.begin();

    expect(tracker.isCurrent(slower)).toBe(false);
    expect(tracker.markLoaded(slower)).toBe(false);
    expect(tracker.isCurrent(newer)).toBe(true);
  });

  it('rejects an in-flight result after focus cleanup', () => {
    const tracker = createRefreshTracker();
    const request = tracker.begin();

    tracker.invalidate();

    expect(tracker.isCurrent(request)).toBe(false);
  });
});
