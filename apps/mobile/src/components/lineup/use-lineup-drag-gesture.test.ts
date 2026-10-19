import { beforeEach, describe, expect, it, vi } from 'vitest';

const config = vi.hoisted(() => ({ hold: 0, distance: 0, pointers: 0, cancelOutside: true, cursor: 0,
  refs: [] as { current: unknown }[], memo: null as unknown, deps: [] as unknown[],
  callbacks: {} as Record<string, (...args: any[]) => void> }));
vi.mock('react', () => ({
  useMemo: (create: () => unknown, deps: unknown[]) => {
    if (config.memo && deps.every((value, index) => value === config.deps[index])) return config.memo;
    config.deps = deps; return config.memo = create();
  },
  useRef: (current: unknown) => config.refs[config.cursor++] ??= { current },
}));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
vi.mock('react-native-gesture-handler', () => ({ Gesture: { Pan: () => {
  const chain = {
    enabled: () => chain,
    activateAfterLongPress: (hold: number) => { config.hold = hold; return chain; },
    minDistance: (distance: number) => { config.distance = distance; return chain; },
    maxPointers: (pointers: number) => { config.pointers = pointers; return chain; },
    shouldCancelWhenOutside: (value: boolean) => { config.cancelOutside = value; return chain; },
    onBegin: (callback: (...args: any[]) => void) => { config.callbacks.begin = callback; return chain; },
    onStart: (callback: (...args: any[]) => void) => { config.callbacks.start = callback; return chain; },
    onUpdate: (callback: (...args: any[]) => void) => { config.callbacks.move = callback; return chain; },
    onEnd: (callback: (...args: any[]) => void) => { config.callbacks.drop = callback; return chain; },
    onFinalize: (callback: (...args: any[]) => void) => { config.callbacks.finalize = callback; return chain; },
    runOnJS: () => chain,
  };
  return chain;
} } }));

import { LINEUP_DRAG_DISTANCE_PT, useLineupDragGesture } from './use-lineup-drag-gesture';

beforeEach(() => { config.callbacks = {}; config.hold = 0; config.cursor = 0; config.refs = []; config.memo = null; config.deps = []; });
describe('the shared shirt and bench pickup contract', () => {
  it('picks up on six points of movement without a hold and keeps ownership outside the shirt', () => {
    useLineupDragGesture({});
    expect(LINEUP_DRAG_DISTANCE_PT).toBe(6);
    expect(config.hold).toBe(0);
    expect(config.distance).toBe(6);
    expect(config.pointers).toBe(1);
    expect(config.cancelOutside).toBe(false);
  });
  it('keeps the same recognizer across hover renders while calling the latest callbacks', () => {
    const oldMove = vi.fn(), newMove = vi.fn();
    const first = useLineupDragGesture({ onDragMove: oldMove });
    config.callbacks.start({ absoluteX: 1, absoluteY: 2 });
    config.cursor = 0;
    const second = useLineupDragGesture({ onDragMove: newMove });
    expect(second).toBe(first);
    config.callbacks.move({ absoluteX: 9, absoluteY: 20 });
    expect(oldMove).not.toHaveBeenCalled();
    expect(newMove).toHaveBeenCalledWith(9, 20);
  });
  it('does not turn a tap that never activates into drag cleanup', () => {
    const onDragStart = vi.fn(), onDragEnd = vi.fn();
    useLineupDragGesture({ onDragStart, onDragEnd });
    config.callbacks.finalize();
    expect(onDragStart).not.toHaveBeenCalled();
    expect(onDragEnd).not.toHaveBeenCalled();
  });
  it('tracks native viewport coordinates and ends an interrupted drag only once', () => {
    const onDragStart = vi.fn(), onDragMove = vi.fn(), onDrop = vi.fn(), onDragEnd = vi.fn();
    useLineupDragGesture({ onDragStart, onDragMove, onDrop, onDragEnd });
    config.callbacks.start({ absoluteX: 10, absoluteY: 20 });
    config.callbacks.move({ absoluteX: 30, absoluteY: 40 });
    config.callbacks.drop({ absoluteX: 50, absoluteY: 60 }, true);
    config.callbacks.finalize();
    config.callbacks.finalize();
    expect(onDragStart).toHaveBeenCalledWith(10, 20);
    expect(onDragMove).toHaveBeenCalledWith(30, 40);
    expect(onDrop).toHaveBeenCalledWith(50, 60);
    expect(onDragEnd).toHaveBeenCalledTimes(1);
  });
  it('never places a player when the recognizer ends unsuccessfully', () => {
    const onDrop = vi.fn(), onDragEnd = vi.fn();
    useLineupDragGesture({ onDrop, onDragEnd });
    config.callbacks.start({ absoluteX: 10, absoluteY: 20 });
    config.callbacks.drop({ absoluteX: 40, absoluteY: 50 }, false);
    config.callbacks.finalize();
    expect(onDrop).not.toHaveBeenCalled();
    expect(onDragEnd).toHaveBeenCalledTimes(1);
  });
  it('keeps taps but suppresses a drag-generated mouse click until the next real pointer-down', () => {
    const onPress = vi.fn();
    const { onPress: press } = useLineupDragGesture({ onPress });
    config.callbacks.begin(); press();
    expect(onPress).toHaveBeenCalledTimes(1);
    config.callbacks.start({ absoluteX: 10, absoluteY: 20 }); press();
    config.callbacks.finalize(); press();
    expect(onPress).toHaveBeenCalledTimes(1);
    config.callbacks.begin(); press();
    expect(onPress).toHaveBeenCalledTimes(2);
  });
});
