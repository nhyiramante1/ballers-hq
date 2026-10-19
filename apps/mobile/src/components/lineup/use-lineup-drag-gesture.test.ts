import { beforeEach, describe, expect, it, vi } from 'vitest';

const config = vi.hoisted(() => ({ hold: 0, distance: 0, callbacks: {} as Record<string, (...args: any[]) => void> }));
vi.mock('react', () => ({ useMemo: (create: () => unknown) => create(), useRef: (current: unknown) => ({ current }) }));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
vi.mock('react-native-gesture-handler', () => ({ Gesture: { Pan: () => {
  const chain = {
    enabled: () => chain,
    activateAfterLongPress: (hold: number) => { config.hold = hold; return chain; },
    minDistance: (distance: number) => { config.distance = distance; return chain; },
    onStart: (callback: (...args: any[]) => void) => { config.callbacks.start = callback; return chain; },
    onUpdate: (callback: (...args: any[]) => void) => { config.callbacks.move = callback; return chain; },
    onEnd: (callback: (...args: any[]) => void) => { config.callbacks.drop = callback; return chain; },
    onFinalize: (callback: (...args: any[]) => void) => { config.callbacks.finalize = callback; return chain; },
    runOnJS: () => chain,
  };
  return chain;
} } }));

import { LINEUP_DRAG_HOLD_MS, useLineupDragGesture } from './use-lineup-drag-gesture';

beforeEach(() => { config.callbacks = {}; });
describe('the shared shirt and bench pickup contract', () => {
  it('uses the short hold and a four-point movement threshold', () => {
    useLineupDragGesture({});
    expect(LINEUP_DRAG_HOLD_MS).toBe(120);
    expect(config.hold).toBe(120);
    expect(config.distance).toBe(4);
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
    config.callbacks.drop({ absoluteX: 50, absoluteY: 60 });
    config.callbacks.finalize();
    config.callbacks.finalize();
    expect(onDragStart).toHaveBeenCalledWith(10, 20);
    expect(onDragMove).toHaveBeenCalledWith(30, 40);
    expect(onDrop).toHaveBeenCalledWith(50, 60);
    expect(onDragEnd).toHaveBeenCalledTimes(1);
  });
});
