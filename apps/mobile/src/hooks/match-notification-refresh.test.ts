import { describe, expect, it, vi } from 'vitest';

import { notifyFocusedMatch } from '@/lib/match-notification-events';
import { createMatchNotificationRefresh, subscribeToFocusedMatchRefresh } from './match-notification-refresh';

function deferredQueue() {
  const callbacks: Array<() => void> = [];
  return {
    callbacks,
    defer(callback: () => void) {
      callbacks.push(callback);
      return () => {
        const index = callbacks.indexOf(callback);
        if (index >= 0) callbacks.splice(index, 1);
      };
    },
    runNext() {
      callbacks.shift()?.();
    },
  };
}

describe('match notification refresh scheduling', () => {
  it('reaches the scheduler through the focused-match subscription used by useMatch', async () => {
    const queue = deferredQueue();
    const refresh = vi.fn(async () => undefined);
    const unsubscribe = subscribeToFocusedMatchRefresh({
      slug: 'phi-chi-tonight',
      refresh,
      defer: queue.defer,
    });

    expect(notifyFocusedMatch('another-match')).toBe(false);
    expect(notifyFocusedMatch('phi-chi-tonight')).toBe(true);
    expect(refresh).not.toHaveBeenCalled();
    queue.runNext();
    await Promise.resolve();
    expect(refresh).toHaveBeenCalledOnce();

    unsubscribe();
    expect(notifyFocusedMatch('phi-chi-tonight')).toBe(false);
  });

  it('returns from notification dispatch before starting React-facing refresh work', async () => {
    const queue = deferredQueue();
    const refresh = vi.fn(async () => undefined);
    const scheduler = createMatchNotificationRefresh(refresh, queue.defer);

    scheduler.request();

    expect(refresh).not.toHaveBeenCalled();
    expect(queue.callbacks).toHaveLength(1);
    queue.runNext();
    await Promise.resolve();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('coalesces duplicate delivery before the deferred refresh starts', async () => {
    const queue = deferredQueue();
    const refresh = vi.fn(async () => undefined);
    const scheduler = createMatchNotificationRefresh(refresh, queue.defer);

    scheduler.request();
    scheduler.request();
    scheduler.request();

    expect(queue.callbacks).toHaveLength(1);
    queue.runNext();
    await Promise.resolve();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('allows one trailing refresh when another event arrives during the request', async () => {
    const queue = deferredQueue();
    let releaseFirst: (() => void) | undefined;
    const refresh = vi.fn()
      .mockImplementationOnce(() => new Promise<void>((resolve) => { releaseFirst = resolve; }))
      .mockResolvedValue(undefined);
    const scheduler = createMatchNotificationRefresh(refresh, queue.defer);

    scheduler.request();
    queue.runNext();
    expect(refresh).toHaveBeenCalledOnce();

    scheduler.request();
    scheduler.request();
    releaseFirst?.();
    await Promise.resolve();
    await Promise.resolve();

    expect(queue.callbacks).toHaveLength(1);
    queue.runNext();
    await Promise.resolve();
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('cancels deferred work when the match route loses focus', () => {
    const queue = deferredQueue();
    const refresh = vi.fn(async () => undefined);
    const scheduler = createMatchNotificationRefresh(refresh, queue.defer);

    scheduler.request();
    scheduler.dispose();
    queue.runNext();

    expect(refresh).not.toHaveBeenCalled();
  });
});
