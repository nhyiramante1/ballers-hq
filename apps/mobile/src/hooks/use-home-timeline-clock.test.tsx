import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

const seams = vi.hoisted(() => ({ focus: null as null | (() => (() => void)), resume: null as null | ((state: string) => void), app: { currentState: 'active' }, remove: vi.fn() }));
vi.mock('expo-router', () => ({ useFocusEffect: (callback: () => (() => void)) => { seams.focus = callback; } }));
vi.mock('react-native', () => ({ AppState: { get currentState() { return seams.app.currentState; }, addEventListener: (_event: string, callback: (state: string) => void) => { seams.resume = callback; return { remove: seams.remove }; } } }));
import { HOME_TIMELINE_REFRESH_MS, useHomeTimelineClock } from './use-home-timeline-clock';

afterEach(() => { vi.useRealTimers(); seams.app.currentState = 'active'; vi.clearAllMocks(); });
function mount(refresh: () => Promise<void>, enabled = true) {
  function Probe() { useHomeTimelineClock(refresh, enabled); return null; }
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
    const cleanup = mount(refresh, false);
    await vi.advanceTimersByTimeAsync(HOME_TIMELINE_REFRESH_MS * 2);
    expect(refresh).not.toHaveBeenCalled();
    cleanup();
  });
});
