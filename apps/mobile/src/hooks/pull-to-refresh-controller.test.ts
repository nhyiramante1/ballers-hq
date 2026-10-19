import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { createPullToRefreshController } from './pull-to-refresh-controller';

function scroll(offset: number, extra: Partial<NativeScrollEvent> = {}) {
  return { nativeEvent: {
    contentOffset: { x: 0, y: offset }, contentSize: { width: 390, height: 3200 },
    layoutMeasurement: { width: 390, height: 800 },
    contentInset: { top: 0, bottom: 0, left: 0, right: 0 }, ...extra,
  } } as NativeSyntheticEvent<NativeScrollEvent>;
}

function layout(height: number) {
  return { nativeEvent: { layout: { height } } } as LayoutChangeEvent;
}

function setup(refresh: () => Promise<unknown> = vi.fn(async () => undefined)) {
  const show = vi.fn();
  const scrollTo = vi.fn();
  const controller = createPullToRefreshController({ refresh, show, scrollTo });
  return { ...controller, refresh, show, scrollTo, events: controller.scrollProps };
}

const settle = () => new Promise(resolve => setTimeout(resolve, 0));

describe('Home/Squad scroll recovery', () => {
  it('repairs the blank-page witness: an upward fling leaves an offset beyond newly shortened content', () => {
    const control = setup();
    control.events.onScrollBeginDrag(scroll(0));
    control.events.onScrollEndDrag(scroll(2000, { velocity: { x: 0, y: 3 } }));
    expect(control.scrollTo).not.toHaveBeenCalled();
    control.events.onContentSizeChange(390, 400);
    expect(control.scrollTo).toHaveBeenLastCalledWith({ x: 0, y: 0, animated: false });
    control.events.onMomentumScrollEnd(scroll(2200));
    expect(control.scrollTo).toHaveBeenLastCalledWith({ x: 0, y: 0, animated: false });
    expect(control.refresh).not.toHaveBeenCalled();
  });

  it('recovers a completely blank late scroll even if momentum-end never arrives', () => {
    const control = setup();
    control.events.onContentSizeChange(390, 300);
    control.events.onLayout(layout(800));
    control.events.onScroll(scroll(1400));
    expect(control.scrollTo).toHaveBeenCalledWith({ x: 0, y: 0, animated: false });
  });

  it('keeps legitimate reading positions instead of resetting every refresh to the top', () => {
    const control = setup();
    control.events.onScroll(scroll(400));
    control.events.onContentSizeChange(390, 2000);
    control.events.onLayout(layout(900));
    control.events.onMomentumScrollEnd(scroll(400));
    expect(control.scrollTo).not.toHaveBeenCalled();
  });

  it('forgets the old offset and geometry when a keyed Squad ScrollView is replaced', () => {
    const control = setup();
    control.events.onScroll(scroll(1800));
    control.resetViewport();
    control.events.onContentSizeChange(390, 1000);
    control.events.onLayout(layout(800));
    expect(control.scrollTo).not.toHaveBeenCalled();
    control.events.onMomentumScrollEnd(scroll(0));
    expect(control.scrollTo).not.toHaveBeenCalled();
  });

  it('waits for an active drag to end before correcting a geometry change', () => {
    const control = setup();
    control.events.onScrollBeginDrag(scroll(1800));
    control.events.onContentSizeChange(390, 1000);
    expect(control.scrollTo).not.toHaveBeenCalled();
    control.events.onScrollEndDrag(scroll(1900));
    expect(control.scrollTo).toHaveBeenLastCalledWith({ x: 0, y: 200, animated: false });
  });

  it('respects automatic top and bottom insets and the measured viewport', () => {
    const control = setup();
    const contentInset = { top: 47, bottom: 100, left: 0, right: 0 };
    control.events.onScrollBeginDrag(scroll(-47, { contentInset }));
    control.events.onScrollEndDrag(scroll(-100, { contentInset }));
    expect(control.scrollTo).toHaveBeenLastCalledWith({ x: 0, y: -47, animated: false });
    control.events.onContentSizeChange(390, 1000);
    control.events.onScrollBeginDrag(scroll(700, { contentInset }));
    control.events.onScrollEndDrag(scroll(700, { contentInset }));
    expect(control.scrollTo).toHaveBeenLastCalledWith({ x: 0, y: 300, animated: false });
    control.events.onLayout(layout(1100));
    expect(control.scrollTo).toHaveBeenLastCalledWith({ x: 0, y: 0, animated: false });
  });

  it('does not interpret a large automatic top inset as a pull', async () => {
    const control = setup();
    const contentInset = { top: 180, bottom: 0, left: 0, right: 0 };
    control.events.onScrollBeginDrag(scroll(-180, { contentInset }));
    control.events.onScrollEndDrag(scroll(-190, { contentInset }));
    await settle();
    expect(control.refresh).not.toHaveBeenCalled();
  });

  it('does not arm during a momentum bounce or an end-drag without a start', async () => {
    const control = setup();
    control.events.onScroll(scroll(-180));
    control.events.onScrollEndDrag(scroll(-180));
    await settle();
    expect(control.refresh).not.toHaveBeenCalled();
    expect(control.show).not.toHaveBeenCalledWith('armed');
  });

  it('cancels an upward fling even when it was released inside the pull region', async () => {
    const control = setup();
    control.events.onScrollBeginDrag(scroll(0));
    control.events.onScroll(scroll(-220));
    control.events.onScrollEndDrag(scroll(-150, { velocity: { x: 0, y: 2 } }));
    await settle();
    expect(control.refresh).not.toHaveBeenCalled();
    expect(control.show).toHaveBeenLastCalledWith('idle');
  });

  it.each(['onTouchCancel', 'cancelGesture'] as const)('clears a cancelled armed gesture through %s', async method => {
    const control = setup();
    control.events.onScrollBeginDrag(scroll(0));
    control.events.onScroll(scroll(-150));
    expect(control.show).toHaveBeenLastCalledWith('armed');
    if (method === 'onTouchCancel') control.events.onTouchCancel();
    else control.cancelGesture();
    expect(control.show).toHaveBeenLastCalledWith('idle');
    expect(control.scrollTo).toHaveBeenLastCalledWith({ x: 0, y: 0, animated: false });
    control.events.onScrollEndDrag(scroll(-150));
    await settle();
    expect(control.refresh).not.toHaveBeenCalled();
  });

  it('recovers after refresh finishes while a second gesture and content shrink are in progress', async () => {
    let finish!: () => void;
    const refresh = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
    const control = setup(refresh);
    control.events.onScrollBeginDrag(scroll(0));
    control.events.onScrollEndDrag(scroll(-150));
    await settle();
    control.events.onScrollBeginDrag(scroll(1800));
    control.events.onContentSizeChange(390, 400);
    control.scrollTo.mockClear();
    finish();
    await settle();
    expect(control.scrollTo).not.toHaveBeenCalled();
    control.events.onScrollEndDrag(scroll(2000));
    expect(control.scrollTo).toHaveBeenLastCalledWith({ x: 0, y: 0, animated: false });
    expect(control.show).toHaveBeenLastCalledWith('idle');
    expect(refresh).toHaveBeenCalledTimes(1);
    control.events.onScrollBeginDrag(scroll(0));
    control.events.onScrollEndDrag(scroll(-150));
    await settle();
    expect(refresh).toHaveBeenCalledTimes(2);
    finish();
    await settle();
  });

  it.each(['reject', 'throw'] as const)('unlocks refresh after a %s and permits another deliberate pull', async failure => {
    const refresh = vi.fn(() => {
      if (failure === 'throw') throw new Error('offline');
      return Promise.reject(new Error('offline'));
    });
    const control = setup(refresh);
    for (let attempt = 0; attempt < 2; attempt++) {
      control.events.onScrollBeginDrag(scroll(0));
      control.events.onScrollEndDrag(scroll(-150));
      await settle();
      expect(control.show).toHaveBeenLastCalledWith('idle');
    }
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('cleans up focus loss/unmount without late state or native commands, then recovers on focus', async () => {
    let finish!: () => void;
    const control = setup(vi.fn(() => new Promise<void>(resolve => { finish = resolve; })));
    control.events.onScrollBeginDrag(scroll(0));
    control.events.onScrollEndDrag(scroll(-150));
    await settle();
    control.deactivate();
    control.show.mockClear();
    control.scrollTo.mockClear();
    control.events.onContentSizeChange(390, 300);
    control.events.onScroll(scroll(1800));
    finish();
    await settle();
    expect(control.show).not.toHaveBeenCalled();
    expect(control.scrollTo).not.toHaveBeenCalled();
    control.activate();
    expect(control.show).toHaveBeenLastCalledWith('idle');
    control.events.onScrollBeginDrag(scroll(0));
    control.events.onScroll(scroll(-150));
    expect(control.show).toHaveBeenLastCalledWith('armed');
  });
});
