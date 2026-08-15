import type { PlayerSummary } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { RatingCrest } from '@/components/player/rating-crest';
import { StatTile } from '@/components/player/stat-tile';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { ReliabilityBadge } from '@/components/ui/reliability-badge';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { badgeLabel, punctualityCopy, showRateCopy } from '@/view-models/player';
import { isSignedOut } from '@/view-models/sign-in';

/**
 * The player card.
 *
 * One dominant object — the rating — with everything else annotating it. Previously the
 * rating sat in a tile identical to "Matches", so the screen had four equal things and
 * therefore no subject.
 *
 * Reliability is deliberately *not* a rating-like number. It is the trait the whole
 * product turns on, but framing it as a score invites reading it as a grade; the badge
 * plus a plain sentence keeps it as football banter rather than a performance review,
 * which DESIGN_DIRECTION calls for explicitly.
 */
export default function ProfileScreen() {
  const api = useMatchApi();
  const [player, setPlayer] = useState<PlayerSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [signedOut, setSignedOut] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSignedOut(false);
    try {
      setPlayer(await api.me());
    } catch (cause) {
      // `unauthorized` is separated from every other failure because retrying it cannot
      // work. The generic path offers "Try again", which against a 401 is a control that
      // will fail identically forever — the dead-control shape this codebase has rejected
      // repeatedly. Here it is worse than dead: it hides the fact that the answer is to
      // sign in.
      //
      // This is also what lets the screen stay correct on the mock, which has no session
      // concept and whose `me()` simply succeeds. The API says whether authentication is
      // in play, so nothing here re-derives the provider's mock-or-real decision — that
      // logic has three conditions and a second copy of it would drift.
      if (isSignedOut(cause)) {
        setSignedOut(true);
      } else {
        setError(cause instanceof ApiClientError ? cause.message : 'Could not load your profile.');
      }
    } finally {
      setLoading(false);
    }
  }, [api]);

  /**
   * On focus rather than on mount. A tab that bounced someone to sign-in is still mounted
   * behind it, so `useEffect` never runs again and the screen keeps showing "You're signed
   * out" after they have signed in — CV-15's second half, and the reason navigating back
   * only *appeared* to work.
   *
   * Chosen over subscribing to `authClient.useSession` for two reasons. It behaves the
   * same against the mock, which has no auth endpoint to ask and would answer a session
   * query with a failed request on every screen. And it fixes staleness generally rather
   * than only for sign-in: RSVP on the match screen and come back here, and the numbers
   * are current for the same reason.
   */
  useFocusEffect(useCallback(() => void load(), [load]));

  return (
    <Screen>
      <ThemedText type="caption" themeColor="primary">
        PLAYER CARD
      </ThemedText>

      {loading && <ThemedText themeColor="textSecondary">Loading profile…</ThemedText>}

      {signedOut && (
        <>
          <ThemedText type="section">You&rsquo;re signed out</ThemedText>
          <ThemedText themeColor="textSecondary">
            This card is your record — who you played with, and how often you actually turned
            up. It needs an account to be yours.
          </ThemedText>
          <ActionButton label="Sign in" onPress={() => router.push('/sign-in')} />
        </>
      )}

      {error && (
        <>
          <ThemedText themeColor="warning">{error}</ThemedText>
          <ActionButton label="Try again" onPress={load} />
        </>
      )}

      {player && (
        <>
          <RatingCrest player={player} />

          <View style={styles.reliability}>
            <ReliabilityBadge badge={player.badge} />
            <ThemedText themeColor="textSecondary">{badgeLabel(player.badge)}</ThemedText>
          </View>

          <View style={styles.stats}>
            <StatTile label="Turning up" value={showRateCopy(player.showRate)} />
            <StatTile label="Timing" value={punctualityCopy(player.punctualityMinutes)} />
            <StatTile label="Matches played" value={String(player.matchesPlayed)} />
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  reliability: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap' },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
});
