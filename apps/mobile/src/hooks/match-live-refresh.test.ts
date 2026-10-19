import { afterEach, describe, expect, it, vi } from 'vitest';
import { LIVE_REFRESH_MS } from '@/view-models/live-match';
import { startMatchLiveRefresh } from './match-live-refresh';

const kickoffAt = '2026-10-19T18:00:00Z';
const match = { kickoffAt, durationMin: 180, status: 'filling' };
afterEach(() => vi.useRealTimers());

describe('focused match lifecycle refresh', () => {
  it('wakes an unlocked screen exactly at kickoff, then retries on the live cadence after a failed read', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse(kickoffAt) - 60_000);
    const refresh = vi.fn<() => Promise<void>>().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    const stop = startMatchLiveRefresh(match, refresh);
    await vi.advanceTimersByTimeAsync(59_999);
    expect(refresh).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(refresh).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_MS);
    expect(refresh).toHaveBeenCalledTimes(2);
    stop();
    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_MS * 2);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('does not restart a timer when a pending read finishes after blur', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(kickoffAt);
    let finish!: () => void;
    const refresh = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
    const stop = startMatchLiveRefresh(match, refresh);
    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_MS);
    stop();
    finish();
    await vi.advanceTimersByTimeAsync(LIVE_REFRESH_MS * 2);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(['draft', 'cancelled'])('does not schedule %s matches', async status => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse(kickoffAt) - 60_000);
    const refresh = vi.fn(async () => undefined);
    const stop = startMatchLiveRefresh({ ...match, status }, refresh);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(refresh).not.toHaveBeenCalled();
    stop();
  });
});
