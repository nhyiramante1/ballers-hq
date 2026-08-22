import { describe, expect, it, vi } from 'vitest';

import { notifyFocusedMatch, subscribeToMatchNotifications } from './match-notification-events';

describe('focused match notification events', () => {
  it('reports handled only when a focused subscriber claims the slug', () => {
    const listener = vi.fn((slug: string) => slug === 'phi-chi-tonight');
    const unsubscribe = subscribeToMatchNotifications(listener);

    expect(notifyFocusedMatch('another-match')).toBe(false);
    expect(notifyFocusedMatch('phi-chi-tonight')).toBe(true);
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    expect(notifyFocusedMatch('phi-chi-tonight')).toBe(false);
  });

  it('still reaches later subscribers when an earlier one handles the match', () => {
    const first = vi.fn(() => true);
    const second = vi.fn(() => false);
    const removeFirst = subscribeToMatchNotifications(first);
    const removeSecond = subscribeToMatchNotifications(second);

    expect(notifyFocusedMatch('phi-chi-tonight')).toBe(true);
    expect(first).toHaveBeenCalledOnce();
    expect(second).toHaveBeenCalledOnce();

    removeFirst();
    removeSecond();
  });
});
