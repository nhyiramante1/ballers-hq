import type { ReactNode } from 'react';
import { Image } from 'expo-image';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { Screen } from '@/components/ui/screen';
import { useLaunchHold } from '@/lib/launch-splash';

/**
 * What waiting looks like — the owner's build-5 note: *"Want to have a better loading screen,
 * with maybe a rotating ball icon in the middle instead."*
 *
 * **The app's own mark, rotating**, rather than a drawn approximation or a platform spinner.
 * `android-icon-foreground.png` is the bare ball on transparency — the same green ball with dark
 * seams that is the app's icon — so waiting looks like this product rather than like any RN app.
 *
 * **Centred and given room, because the complaint was as much about the emptiness as the words.**
 * The old state was one line of grey text at the top of an otherwise blank screen, which reads as
 * a screen that has failed rather than one that is working.
 *
 * The label stays. A spinner alone says *something is happening*; the sentence says *which*
 * something, and that is what a person waiting on a slow connection actually wants to know.
 */

/** Slow enough to read as a ball turning rather than a spinner racing. */
const ROTATION_MS = 2200;
const BALL_SIZE = 72;

export function LoadingBall({ label }: { label: string }) {
  // During a cold open any loader keeps the iOS splash up, so launch shows one screen, not four.
  useLaunchHold();
  const spin = useSharedValue(0);

  useEffect(() => {
    spin.value = withRepeat(
      withTiming(360, { duration: ROTATION_MS, easing: Easing.linear }),
      -1,
    );
  }, [spin]);

  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }] }));

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      style={styles.container}
    >
      <Animated.View style={style}>
        <Image
          source={require('@/assets/images/android-icon-foreground.png')}
          style={styles.ball}
          contentFit="contain"
          /**
           * The asset carries transparent padding around the mark for the Android adaptive-icon
           * safe zone. Scaling up inside the box recovers the ball's optical size rather than
           * leaving it small in a large empty square.
           */
        />
      </Animated.View>
      <ThemedText themeColor="textSecondary">{label}</ThemedText>
    </View>
  );
}

/**
 * A full-height initial-loading surface: the primary tabs and, since the owner's 2026-10-14 note
 * ("at least centered"), every detail screen that used to show a bare "Loading…" in the corner.
 * A screen with a back button keeps it while loading.
 */
export function CenteredLoadingScreen({ label, pinnedHeader }: { label: string; pinnedHeader?: ReactNode }) {
  return (
    <Screen placeholder pinnedHeader={pinnedHeader} contentStyle={styles.screen}>
      <LoadingBall label={label} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', justifyContent: 'center', gap: 16, paddingVertical: 48 },
  ball: { width: BALL_SIZE, height: BALL_SIZE },
  screen: { flexGrow: 1, justifyContent: 'center' },
});
