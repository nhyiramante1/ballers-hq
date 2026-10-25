import { AccessibilityInfo, Animated, Easing, Platform } from 'react-native';

export const RECRUITING_PULSE_HALF_MS = 700;

/** Static until the OS explicitly allows motion. Owns one focus-scoped animation/listener. */
export function startRecruitingDotPulse(pulse: Animated.Value): () => void {
  let active = true;
  let preferenceChanged = false;
  let animation: Animated.CompositeAnimation | undefined;
  const applyPreference = (reduced: boolean) => {
    if (!active) return;
    animation?.stop(); animation = undefined;
    pulse.setValue(0);
    if (reduced) return;
    const config = { duration: RECRUITING_PULSE_HALF_MS, easing: Easing.inOut(Easing.quad),
      useNativeDriver: Platform.OS !== 'web', isInteraction: false };
    animation = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { ...config, toValue: 1 }),
      Animated.timing(pulse, { ...config, toValue: 0 }),
    ]));
    animation.start();
  };
  const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', reduced => {
    preferenceChanged = true; applyPreference(reduced);
  });
  void AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
    if (!preferenceChanged) applyPreference(reduced);
  }, () => { if (!preferenceChanged) applyPreference(true); });
  return () => {
    active = false; animation?.stop(); pulse.setValue(0); subscription.remove();
  };
}
