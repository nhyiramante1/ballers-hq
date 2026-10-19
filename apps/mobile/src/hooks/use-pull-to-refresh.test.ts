import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, ScrollView } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-router', () => ({ useFocusEffect: vi.fn() }));

import { PULL_TO_REFRESH_DISTANCE, pullStage, usePullToRefresh } from './use-pull-to-refresh';

type Pull = ReturnType<typeof usePullToRefresh>;

function dragEndAt(offsetY: number) {
  return { nativeEvent: { contentOffset: { y: offsetY } } } as NativeSyntheticEvent<NativeScrollEvent>;
}

describe('deliberate pull-to-refresh (owner, 2026-09-29)', () => {
  it('binds repair to the current native node and resets geometry on a keyed remount', () => {
    let pull!: Pull;
    function Probe() { pull = usePullToRefresh(vi.fn(async () => undefined)); return null; }
    renderToStaticMarkup(createElement(Probe));
    const first = { scrollTo: vi.fn() };
    const second = { scrollTo: vi.fn() };
    pull.scrollRef(first as unknown as ScrollView);
    pull.scrollProps.onContentSizeChange(390, 3200);
    pull.scrollProps.onLayout({ nativeEvent: { layout: { height: 800 } } } as LayoutChangeEvent);
    pull.scrollProps.onScroll(dragEndAt(1800));
    pull.scrollRef(null);
    pull.scrollRef(second as unknown as ScrollView);
    pull.scrollProps.onContentSizeChange(390, 1000);
    pull.scrollProps.onLayout({ nativeEvent: { layout: { height: 800 } } } as LayoutChangeEvent);
    expect(first.scrollTo).not.toHaveBeenCalled();
    expect(second.scrollTo).not.toHaveBeenCalled();
  });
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

  it('starts once on release past the line and stays locked until that refresh settles', async () => {
    let finish!: () => void;
    const refresh = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    let pull!: Pull;
    function Probe() {
      pull = usePullToRefresh(refresh);
      return null;
    }
    renderToStaticMarkup(createElement(Probe));

    pull.scrollProps.onScrollBeginDrag(dragEndAt(0));
    pull.scrollProps.onScrollEndDrag(dragEndAt(-PULL_TO_REFRESH_DISTANCE));
    pull.scrollProps.onScrollEndDrag(dragEndAt(-200));
    await Promise.resolve();

    expect(refresh).toHaveBeenCalledTimes(1);
    finish();
    await refresh.mock.results[0]?.value;
    await new Promise((resolve) => setTimeout(resolve, 0));

    pull.scrollProps.onScrollBeginDrag(dragEndAt(0));
    pull.scrollProps.onScrollEndDrag(dragEndAt(-PULL_TO_REFRESH_DISTANCE));
    await Promise.resolve();
    expect(refresh).toHaveBeenCalledTimes(2);
  });
});
