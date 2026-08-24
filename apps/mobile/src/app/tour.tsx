import { SymbolView } from 'expo-symbols';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type NativeSyntheticEvent, type NativeScrollEvent } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useTourStore } from '@/hooks/use-tour-store';
import {
  CURRENT_TOUR_VERSION,
  isValidTourIndex,
  nextTourIndex,
  previousTourIndex,
  primaryControlLabel,
  TOUR_CARDS,
  tourStepNumber,
} from '@/view-models/tour';

/**
 * The feature walkthrough — CV-102.
 *
 * **A full-screen card carousel, the owner's call over spotlight coach-marks.** Spotlight needs
 * live-element measurement — the same `onLayout`/`ResizeObserver` unreliability that just made
 * `JerseyCard` abandon `onLayout` for `useWindowDimensions` on web. This screen uses the same
 * fix pre-emptively: card width comes from the window, never from a measured layout.
 *
 * **No new illustration assets** — `DESIGN_DIRECTION.md` rules out generic football imagery,
 * and none exist to reuse. Each card is one dominant `SymbolView` icon in the accent colour, a
 * title, one line of body, progress dots, and the controls — "the icon+type version… that ships
 * in a day," per the brief.
 *
 * **Never gates app entry.** Nothing here blocks: the screen renders its first card immediately
 * regardless of whether the seen-flag has finished loading, `router.push` (not a suspense
 * boundary) put it on screen, and Skip is reachable from card one. A failed store read or write
 * degrades silently — see `tour-store.ts` — and never stops navigation.
 *
 * **`?replay=1` is Account's "Show me around."** Rather than clearing the persisted seen-version
 * (which would need reasoning about what happens if the tour version changes between visits),
 * the replay path skips this screen's own re-entry check and returns to Account instead of Home
 * when finished. The store is still written on completion either way — idempotent, and it keeps
 * the version current if it had drifted.
 */
export default function TourScreen() {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const { replay } = useLocalSearchParams<{ replay?: string }>();
  const isReplay = replay === '1';
  const store = useTourStore();

  const [index, setIndex] = useState(0);
  const scrollRef = useRef<ScrollView>(null);

  const finish = useCallback(() => {
    // Best-effort and fire-and-forget, per the brief: "A failure to read or write the seen-flag
    // must fall through to the app, never block it." Navigation does not wait on this promise.
    void store.write(CURRENT_TOUR_VERSION);
    if (isReplay) router.back();
    else router.replace('/');
  }, [store, isReplay]);

  const goTo = useCallback((next: number) => {
    if (!isValidTourIndex(next)) return;
    setIndex(next);
    scrollRef.current?.scrollTo({ x: next * width, animated: true });
  }, [width]);

  // Keeps the button-driven index in sync with a swipe, the other way the carousel moves.
  // Rounded rather than floored: mid-gesture offsets should snap to the nearer card, not
  // always the one being left.
  const onSwipeSettled = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const settled = Math.round(event.nativeEvent.contentOffset.x / width);
    if (isValidTourIndex(settled)) setIndex(settled);
  }, [width]);

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      {/*
        Skip is reachable from every card, including the first — the owner's explicit
        constraint: "a tour must never trap." It is `secondary`, per `action-button.tsx`'s
        tone vocabulary — the way out, and only that — never `primary`, which this screen
        reserves for Next/Done.
      */}
      <View style={styles.topRow}>
        <ActionButton
          label="Skip"
          tone="secondary"
          accessibilityLabel="Skip the walkthrough"
          onPress={finish}
        />
      </View>

      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onSwipeSettled}
        style={styles.deck}>
        {TOUR_CARDS.map((card) => (
          <View key={card.id} style={[styles.card, { width }]}>
            <SymbolView
              name={card.icon}
              size={96}
              weight="regular"
              tintColor={theme.primary}
            />
            <ThemedText type="title" style={styles.title}>{card.title}</ThemedText>
            <ThemedText themeColor="textSecondary" style={styles.body}>{card.body}</ThemedText>
          </View>
        ))}
      </ScrollView>

      <View style={styles.footer}>
        <View accessibilityLabel={`Step ${tourStepNumber(index)} of ${TOUR_CARDS.length}`} style={styles.dots}>
          {TOUR_CARDS.map((card, dotIndex) => (
            <View
              key={card.id}
              style={[
                styles.dot,
                { backgroundColor: dotIndex === index ? theme.primary : theme.border },
              ]}
            />
          ))}
        </View>

        <View style={styles.controls}>
          {/*
            Back has nowhere to go from card one, so it is simply absent there rather than
            disabled — a disabled control still claims a slot to explain, and there is
            nothing to explain about card one lacking a predecessor.
          */}
          {index > 0 && (
            <ActionButton
              label="Back"
              tone="secondary"
              onPress={() => goTo(previousTourIndex(index))}
            />
          )}
          <ActionButton
            label={primaryControlLabel(index)}
            onPress={() => {
              const next = nextTourIndex(index);
              if (next === index) finish();
              else goTo(next);
            }}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topRow: { flexDirection: 'row', justifyContent: 'flex-end', padding: Spacing.three },
  deck: { flex: 1 },
  card: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
  title: { textAlign: 'center' },
  body: { textAlign: 'center' },
  footer: { gap: Spacing.three, padding: Spacing.three },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.compact },
  dot: { width: 8, height: 8, borderRadius: Radius.pill },
  controls: { flexDirection: 'row', gap: Spacing.two, justifyContent: 'flex-end' },
});
