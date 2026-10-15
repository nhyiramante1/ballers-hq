import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { CheckInPrompt } from '@/view-models/check-in-prompt';

const PIN_ICON = { ios: 'mappin.and.ellipse', android: 'location_on', web: 'location_on' } as const;

/**
 * **The check-in call — owner, 2026-09-29: "make the UI inviting" so nobody forgets on the pitch.**
 * A filled card in the pitch green, a pin that breathes, and one big "I'm here" that goes straight
 * into the location check. The whole card is the button, so a thumb on the touchline cannot miss it.
 */
export function CheckInCallout({ prompt, onCheckIn }: { prompt: CheckInPrompt; onCheckIn: () => void }) {
  const theme = useTheme();
  const pulse = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (active) setReduceMotion(enabled);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    // A static pin retains the complete call to action for people who disable motion. Wait for
    // the setting before starting, so Reduce Motion never gets even one unsolicited pulse.
    if (reduceMotion !== false) {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 1100, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 0, useNativeDriver: true }),
      Animated.delay(500),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse, reduceMotion]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${prompt.title}. ${prompt.line}`}
      accessibilityHint="Checks your location against the pitch"
      onPress={onCheckIn}
      style={({ pressed }) => [styles.card, { backgroundColor: theme.primary }, pressed && styles.pressed]}>
      <View style={styles.row}>
        <View style={styles.pinWrap}>
          <Animated.View
            pointerEvents="none"
            style={[styles.ring, {
              borderColor: theme.onPrimary,
              opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }),
              transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.6] }) }],
            }]}
          />
          <View style={[styles.pin, { backgroundColor: theme.onPrimary }]}>
            <SymbolView name={PIN_ICON} size={22} weight="bold" tintColor={theme.primary} />
          </View>
        </View>
        <View style={styles.copy}>
          <ThemedText type="caption" style={[styles.eyebrow, { color: theme.onPrimary }]}>
            {prompt.phase === 'ended' ? 'FULL TIME' : prompt.phase === 'started' ? 'BALL IS ROLLING' : 'AT THE PITCH?'}
          </ThemedText>
          {/*
            The action is already said by the eyebrow and button. Repeating "Check in at" here
            consumed the first line, then ellipsized venues such as Riverside Training Ground in
            Home's wide context rail. The venue now owns both title lines; the complete action stays
            in the accessible label through `prompt.title`.
          */}
          <ThemedText type="section" style={{ color: theme.onPrimary }} numberOfLines={2}>{prompt.venueName}</ThemedText>
          <ThemedText type="small" style={[styles.line, { color: theme.onPrimary }]}>{prompt.line}</ThemedText>
        </View>
      </View>
      <View style={[styles.button, { backgroundColor: theme.onPrimary }]}>
        <ThemedText type="smallBold" style={[styles.buttonLabel, { color: theme.primary }]}>I’m here · Check in</ThemedText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.lg, padding: Spacing.three, gap: Spacing.three },
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  pinWrap: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 48, height: 48, borderRadius: 24, borderWidth: 2 },
  pin: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, gap: 2 },
  eyebrow: { opacity: 0.85, letterSpacing: 1 },
  line: { opacity: 0.9 },
  button: { borderRadius: Radius.pill, paddingVertical: Spacing.three, alignItems: 'center' },
  buttonLabel: { fontSize: 17 },
});
