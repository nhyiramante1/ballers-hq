import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions, type NativeSyntheticEvent, type NativeScrollEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FormationPitch } from '@/components/lineup/formation-pitch';
import { RsvpControl } from '@/components/match/rsvp-control';
import { JerseyCard } from '@/components/player/jersey-card';
import { SquadSelector } from '@/components/squad/squad-selector';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { exampleMatch } from '@/components/ui/example-match';
import { MatchCard } from '@/components/ui/match-card';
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
  TOUR_LINEUP,
  TOUR_PLAYER,
  TOUR_SQUADS,
  type TourPreview as TourPreviewKind,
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
 * **No screenshots and no measured spotlight.** CV-107 renders the app's own components in a
 * fixed preview canvas. The highlight ring wraps the subject in normal layout, so it moves and
 * sizes with that subject without `onLayout`, coordinates, or a second description of its shape.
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
  const insets = useSafeAreaInsets();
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
      {/*
        **Inset by hand, because this screen deliberately is not a `Screen`.** The paging deck
        below needs the full window width to page correctly, so the root is a bare `View` and
        nothing applies a safe-area inset — which put Skip underneath the status bar and the
        Dynamic Island. Owner-reported on build 13: "skip for the walkthrough is too high."
        Padding the row rather than wrapping the root keeps the deck full-bleed.
      */}
      <View style={[styles.topRow, { paddingTop: insets.top + Spacing.two }]}>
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
            <TourPreview kind={card.preview} availableWidth={width - Spacing.three * 2} />
            <View style={styles.copy}>
              <ThemedText type="title" style={styles.title}>{card.title}</ThemedText>
              <ThemedText themeColor="textSecondary" style={styles.body}>{card.body}</ThemedText>
            </View>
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

const PREVIEW_CANVAS_WIDTH = 360;
const PREVIEW_HEIGHT: Record<TourPreviewKind, number> = {
  match: 310,
  rsvp: 250,
  squad: 150,
  player: 310,
  lineup: 310,
};
const MAX_PREVIEW_SCALE: Record<TourPreviewKind, number> = {
  match: 0.78,
  rsvp: 1,
  squad: 1,
  player: 0.54,
  lineup: 0.5,
};

function TourPreview({ kind, availableWidth }: { kind: TourPreviewKind; availableWidth: number }) {
  const theme = useTheme();
  const stageWidth = Math.max(0, Math.min(420, availableWidth));
  const fitScale = Math.max(0, Math.min(1, (stageWidth - Spacing.two * 2) / PREVIEW_CANVAS_WIDTH));
  const scale = Math.min(MAX_PREVIEW_SCALE[kind], fitScale);
  const scaledWidth = PREVIEW_CANVAS_WIDTH * scale;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={previewAccessibilityLabel(kind)}
      style={[
        styles.previewStage,
        {
          width: stageWidth,
          height: PREVIEW_HEIGHT[kind],
          borderColor: theme.border,
          backgroundColor: theme.backgroundElement,
        },
      ]}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={[
          styles.previewCanvas,
          {
            left: (stageWidth - scaledWidth) / 2,
            transform: [{ scale }],
            transformOrigin: 'top left',
          },
        ]}>
        <PreviewContents kind={kind} />
      </View>
    </View>
  );
}

function PreviewContents({ kind }: { kind: TourPreviewKind }) {
  if (kind === 'match') {
    return (
      <View style={styles.previewStack}>
        <MatchCard match={exampleMatch()} />
        <Highlight>
          <ActionButton label="Call the ball" onPress={() => undefined} />
        </Highlight>
      </View>
    );
  }

  if (kind === 'rsvp') {
    return (
      <Highlight>
        <RsvpControl value="in" disabled={false} onChange={() => undefined} />
      </Highlight>
    );
  }

  if (kind === 'squad') {
    return (
      <Highlight>
        <SquadSelector squads={TOUR_SQUADS} selectedId={TOUR_SQUADS[0]?.id ?? null} onSelect={() => undefined} />
      </Highlight>
    );
  }

  if (kind === 'player') {
    return (
      <Highlight>
        <View style={styles.jerseyPreview}>
          <JerseyCard player={TOUR_PLAYER} isOwn />
        </View>
      </Highlight>
    );
  }

  return (
    <Highlight>
      <FormationPitch
        players={TOUR_LINEUP}
        viewerId={TOUR_LINEUP[0]?.userId ?? null}
        generated
      />
    </Highlight>
  );
}

function Highlight({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return <View style={[styles.highlight, { borderColor: theme.primary }]}>{children}</View>;
}

function previewAccessibilityLabel(kind: TourPreviewKind): string {
  const labels: Record<TourPreviewKind, string> = {
    match: 'Example match card with the Call the ball button highlighted',
    rsvp: 'Match RSVP choices highlighted',
    squad: 'Squad selector highlighted',
    player: 'Player jersey card highlighted',
    lineup: 'Generated formation with two teams highlighted',
  };
  return labels[kind];
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topRow: { flexDirection: 'row', justifyContent: 'flex-end', padding: Spacing.three },
  deck: { flex: 1 },
  card: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
  },
  previewStage: {
    position: 'relative',
    overflow: 'hidden',
    borderWidth: 1,
    borderRadius: Radius.lg,
  },
  previewCanvas: {
    position: 'absolute',
    top: Spacing.two,
    width: PREVIEW_CANVAS_WIDTH,
  },
  previewStack: { gap: Spacing.two },
  jerseyPreview: { paddingHorizontal: Spacing.three },
  highlight: {
    borderWidth: 3,
    borderRadius: Radius.lg,
    padding: 4,
  },
  copy: { alignItems: 'center', gap: Spacing.one },
  title: { textAlign: 'center' },
  body: { textAlign: 'center' },
  footer: { gap: Spacing.three, padding: Spacing.three },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.compact },
  dot: { width: 8, height: 8, borderRadius: Radius.pill },
  controls: { flexDirection: 'row', gap: Spacing.two, justifyContent: 'flex-end' },
});
