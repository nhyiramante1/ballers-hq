import { AccessibilityInfo, Animated } from 'react-native';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { RECRUITING_PULSE_HALF_MS, startRecruitingDotPulse } from './recruiting-dot-pulse';

const start = vi.fn(), stop = vi.fn(), remove = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove } as unknown as ReturnType<typeof AccessibilityInfo.addEventListener>);
  vi.spyOn(Animated, 'loop').mockReturnValue({ start, stop, reset: vi.fn() });
  vi.spyOn(Animated, 'timing').mockReturnValue({ start: vi.fn(), stop: vi.fn(), reset: vi.fn() });
});
afterEach(() => vi.restoreAllMocks());
const preferenceChange = () => vi.mocked(AccessibilityInfo.addEventListener).mock.calls[0]![1] as unknown as (value: boolean) => void;

it.each([true, false])('starts only after the system permits motion (Reduce Motion %s)', async reduced => {
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduced);
  const cleanup = startRecruitingDotPulse(new Animated.Value(0));
  expect(start).not.toHaveBeenCalled();
  await Promise.resolve();
  expect(start).toHaveBeenCalledTimes(reduced ? 0 : 1);
  expect(RECRUITING_PULSE_HALF_MS * 2).toBe(1400);
  if (!reduced) {
    expect(Animated.timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ duration: 700, toValue: 1, isInteraction: false }));
    expect(Animated.timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ duration: 700, toValue: 0 }));
  }
  cleanup(); expect(remove).toHaveBeenCalledOnce();
});
it('stops and returns to a static dot as soon as Reduce Motion changes, then restarts when allowed', async () => {
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  const pulse = new Animated.Value(0), reset = vi.spyOn(pulse, 'setValue');
  const cleanup = startRecruitingDotPulse(pulse); await Promise.resolve();
  preferenceChange()(true); expect(stop).toHaveBeenCalledOnce(); expect(reset).toHaveBeenLastCalledWith(0);
  preferenceChange()(false); expect(start).toHaveBeenCalledTimes(2);
  cleanup(); expect(stop).toHaveBeenCalledTimes(2); expect(remove).toHaveBeenCalledOnce();
});
it('does not let a late initial preference override a newer OS event', async () => {
  let resolve!: (value: boolean) => void;
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(new Promise(done => { resolve = done; }));
  const cleanup = startRecruitingDotPulse(new Animated.Value(0));
  preferenceChange()(true); resolve(false); await Promise.resolve();
  expect(start).not.toHaveBeenCalled(); cleanup();
});
it('keeps the dot static if the preference query fails', async () => {
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockRejectedValue(new Error('Unavailable'));
  const cleanup = startRecruitingDotPulse(new Animated.Value(0)); await Promise.resolve();
  expect(start).not.toHaveBeenCalled(); cleanup();
});
it('stops on seen/unmount/blur cleanup and ignores late callbacks', async () => {
  let resolve!: (value: boolean) => void;
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(new Promise(done => { resolve = done; }));
  const cleanup = startRecruitingDotPulse(new Animated.Value(0)); cleanup();
  resolve(false); preferenceChange()(false); await Promise.resolve();
  expect(start).not.toHaveBeenCalled(); expect(remove).toHaveBeenCalledOnce();
});
