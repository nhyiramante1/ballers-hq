import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

const seams = vi.hoisted(() => ({ focus: null as null | (() => (() => void)), resume: null as null | ((state: string) => void), app: { currentState: 'active' }, remove: vi.fn() }));
vi.mock('expo-router', () => ({ useFocusEffect: (callback: () => (() => void)) => { seams.focus = callback; } }));
vi.mock('react-native', () => ({ AppState: { get currentState() { return seams.app.currentState; }, addEventListener: (_event: string, callback: (state: string) => void) => { seams.resume = callback; return { remove: seams.remove }; } } }));
import { HOME_TIMELINE_REFRESH_MS, useHomeTimelineClock } from './use-home-timeline-clock';

afterEach(() => { vi.useRealTimers(); seams.app.currentState = 'active'; vi.clearAllMocks(); });
function mount(refresh: () => Promise<void>, shouldRefresh: (now: Date) => boolean = () => true) {
  function Probe() { useHomeTimelineClock(refresh, shouldRefresh); return null; }
  renderToStaticMarkup(<Probe />);
  return seams.focus!();
}

describe('focused Home lifecycle refresh', () => {
  it('polls without navigation and removes timers/listeners on blur', async () => {
    vi.useFakeTimers();
    const refresh = vi.fn(async () => {});
    const cleanup = mount(refresh);
    await vi.advanceTimersByTimeAsync(HOME_TIMELINE_REFRESH_MS);
    expect(refresh).toHaveBeenCalledTimes(1);
    cleanup();
    await vi.advanceTimersByTimeAsync(HOME_TIMELINE_REFRESH_MS);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(seams.remove).toHaveBeenCalledTimes(1);
  });
  it('pauses while backgrounded, refreshes on resume and avoids overlapping polls', async () => {
    vi.useFakeTimers();
    let finish!: () => void;
    const refresh = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
    const cleanup = mount(refresh);
    seams.app.currentState = 'background';
    await vi.advanceTimersByTimeAsync(HOME_TIMELINE_REFRESH_MS);
    expect(refresh).not.toHaveBeenCalled();
    seams.app.currentState = 'active';
    seams.resume!('active');
    await vi.advanceTimersByTimeAsync(HOME_TIMELINE_REFRESH_MS * 2);
    expect(refresh).toHaveBeenCalledTimes(1);
    finish();
    await vi.advanceTimersByTimeAsync(HOME_TIMELINE_REFRESH_MS);
    expect(refresh).toHaveBeenCalledTimes(2);
    cleanup();
  });
  it('does not poll when no active or awaiting-reveal match exists', async () => {
    vi.useFakeTimers();
    const refresh = vi.fn(async () => {});
    const cleanup = mount(refresh, () => false);
    await vi.advanceTimersByTimeAsync(HOME_TIMELINE_REFRESH_MS * 2);
    expect(refresh).not.toHaveBeenCalled();
    cleanup();
  });
  it('evaluates the current local time to enter and leave a poll window without a reload', async () => {
    vi.useFakeTimers();
    const start = Date.parse('2026-10-19T16:00:00Z');
    vi.setSystemTime(start);
    const refresh = vi.fn(async () => {});
    const predicate = vi.fn((now: Date) => now.getTime() >= start + 60_000 && now.getTime() <= start + 90_000);
    const cleanup = mount(refresh, predicate);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(refresh).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(refresh).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(refresh).toHaveBeenCalledTimes(2);
    expect(predicate).toHaveBeenLastCalledWith(new Date(start + 150_000));
    cleanup();
  });
  it('refreshes once on foreground outside the polling window, then stays quiet', async () => {
    vi.useFakeTimers();
    const refresh = vi.fn(async () => {});
    const cleanup = mount(refresh, () => false);
    seams.app.currentState = 'background';
    await vi.advanceTimersByTimeAsync(HOME_TIMELINE_REFRESH_MS * 10);
    expect(refresh).not.toHaveBeenCalled();
    seams.app.currentState = 'active';
    seams.resume!('active');
    await vi.advanceTimersByTimeAsync(HOME_TIMELINE_REFRESH_MS * 10);
    expect(refresh).toHaveBeenCalledTimes(1);
    cleanup();
  });
  it('releases the overlap guard after a failed request and keeps ticking', async () => {
    vi.useFakeTimers();
    const refresh = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    const cleanup = mount(refresh);
    await vi.advanceTimersByTimeAsync(HOME_TIMELINE_REFRESH_MS * 2);
    expect(refresh).toHaveBeenCalledTimes(2);
    cleanup();
  });

});
