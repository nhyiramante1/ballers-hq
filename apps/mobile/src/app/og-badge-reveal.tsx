import type { MyProfile } from '@campus-ball/shared/contract';
import { APP_NAME } from '@campus-ball/shared/config';
import { ApiClientError } from '@campus-ball/shared/mock';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { PlayerBadge } from '@/components/player/player-badge';
import { RatingCrest } from '@/components/player/rating-crest';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { CenteredLoadingScreen } from '@/components/ui/loading-ball';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';

/**
 * The one-time OG-badge reveal — new brief, 2026-08-24, owner-directed.
 *
 * **Pushed by `check-in/[id].tsx` immediately after a check-in that just earned the badge**,
 * per `shouldShowOgRevealPopup` (`view-models/og-reveal.ts`). This screen does not re-decide
 * whether it belongs here — the caller already made that call and persisted it, the same
 * division of responsibility `rate/[id].tsx` uses. It fetches its own copy of the profile
 * purely to render it, exactly as `profile.tsx` does.
 *
 * **Renders the real card, not an illustration** — CV-107's lesson applied here too: a
 * screenshot of the profile tab goes stale the moment that screen changes. `RatingCrest` is
 * the actual component the profile tab renders, so this cannot drift from what "your
 * profile" will actually show a moment later.
 *
 * **The badge is drawn unconditionally.** `showsFoundingBadge` is CV-110's gate for whether
 * a badge belongs on a card at all; a screen whose entire reason to exist is announcing that
 * badge does not need to re-ask that question — the caller already established it. It is not
 * placed on `RatingCrest` itself, since wiring the corner mark into that component is CV-110's
 * own seam and not this brief's to pre-empt.
 */
export default function OgBadgeRevealScreen() {
  const api = useMatchApi();
  const [player, setPlayer] = useState<MyProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api.me().then((loaded) => {
      if (active) setPlayer(loaded);
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof ApiClientError ? cause.message : 'Could not load your profile.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [api]);

  const goToProfile = () => {
    // Only when something is stacked: with nothing to dismiss, POP_TO_TOP is unhandled and React
    // Navigation shows its development red box (owner's device pass, 2026-09-27).
    if (router.canDismiss()) router.dismissAll();
    router.replace('/(tabs)/profile' as never);
  };

  if (loading) return <CenteredLoadingScreen label="Loading your badge…" />;

  if (!player) {
    return (
      <Screen presentedAsModal>
        <ThemedText type="section">Could not load your badge</ThemedText>
        {error && <ThemedText themeColor="warning">{error}</ThemedText>}
        <ActionButton label="Back to match" tone="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen presentedAsModal>
      {/*
        `player-badge.tsx` only defines `sm`/`md`, sized for a corner mark or a roster row —
        neither is a hero size. Scaling the rendered primitive rather than adding a third size
        to that component: the size vocabulary is CV-110's to extend, and a transform here
        costs nothing else on this screen.
      */}
      <View style={styles.badgeRow}>
        <View style={styles.badgeHero}>
          <PlayerBadge kind="founder" size="md" />
        </View>
      </View>

      <ThemedText type="caption" themeColor="primary">BADGE EARNED</ThemedText>
      <ThemedText type="title">You've earned the {APP_NAME} OG badge</ThemedText>
      <ThemedText themeColor="textSecondary">
        For joining early and turning up. It's on your profile now — anyone who sees your card
        sees it too.
      </ThemedText>

      <RatingCrest player={player} />

      <ActionButton label="Go see it on your profile" onPress={goToProfile} />
      <ActionButton label="Back to match" tone="secondary" onPress={() => router.back()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  badgeRow: { flexDirection: 'row', justifyContent: 'center', marginTop: Spacing.two },
  badgeHero: { transform: [{ scale: 2.4 }] },
});
