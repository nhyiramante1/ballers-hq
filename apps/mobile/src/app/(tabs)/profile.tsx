import type { AppMode, MyProfile } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { JerseyCard } from '@/components/player/jersey-card';
import { InviteCodeSection } from '@/components/referrals/invite-code-section';
import { RatingCrest } from '@/components/player/rating-crest';
import { StatTile } from '@/components/player/stat-tile';
import { ThemedText } from '@/components/themed-text';
import { FirstVisitHint } from '@/components/ui/first-visit-hint';
import { FeedbackEntry } from '@/components/ui/feedback-entry';
import { ActionButton } from '@/components/ui/action-button';
import { CenteredLoadingScreen } from '@/components/ui/loading-ball';
import { Screen } from '@/components/ui/screen';
import { ProfileWideContext } from '@/components/profile/profile-wide-context';
import { Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { createRefreshTracker } from '@/hooks/use-match-refresh';
import { useWideWebLayout } from '@/hooks/use-wide-web-layout';
import { punctualityCopy, showRateCopy } from '@/view-models/player';
import { isSignedOutFailure, loadFailureMessage } from '@/view-models/load-failure';
import { tabScreenState } from '@/view-models/tab-screen-state';
import { showsPlayerSettings } from '@/view-models/organiser-account';
import { modeSwitchRefusal } from '@/view-models/app-mode-switch';
import { isSignedOut } from '@/view-models/sign-in';
import { useAppMode } from '@/providers/app-mode-provider';
import AccountScreen from '@/app/account';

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
/**
 * **Organising mode shows Account here, not the player card — owner, 2026-09-26 (option A).** The
 * shirt, rating and reliability describe a player; an organiser's third tab is their account.
 */
export default function ProfileTab() {
  const { appMode } = useAppMode();
  return showsPlayerSettings(appMode) ? <ProfileScreen /> : <AccountScreen asTab />;
}

function ProfileScreen() {
  const api = useMatchApi();
  const { setAppMode } = useAppMode();
  const wideWeb = useWideWebLayout();
  const [player, setPlayer] = useState<MyProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  // Tracked and deliberately not rendered — the reasoning is in `squad.tsx`, where the
  // same decision is written out once rather than twice.
  const [refreshing, setRefreshing] = useState(false);
  const [modeSaving, setModeSaving] = useState(false);
  const [modeError, setModeError] = useState<string | null>(null);

  const refreshTracker = useRef(createRefreshTracker());

  const load = useCallback(async () => {
    // CB-26's tracker, not a second convention. Returning to this tab used to clear a
    // card that was already right and re-render it identically a moment later.
    const token = refreshTracker.current.begin();
    setLoading(token.initial);
    setRefreshing(!token.initial);
    setError(null);
    setSignedOut(false);
    try {
      const loaded = await api.me();
      if (!refreshTracker.current.markLoaded(token)) return;
      setPlayer(loaded);
    } catch (cause) {
      if (!refreshTracker.current.isCurrent(token)) return;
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
      if (isSignedOutFailure(cause)) {
        setSignedOut(true);
      } else {
        // Carries the underlying cause rather than replacing it. The bare fallback is
        // what the owner saw after signing out on 2026-08-16, and it named nothing.
        setError(loadFailureMessage(cause, 'Could not load your profile.'));
      }
    } finally {
      if (refreshTracker.current.isCurrent(token)) {
        setLoading(false);
        setRefreshing(false);
      }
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
   *
   * Leaving invalidates a request still in flight, so a slow response cannot land on a
   * screen the reader has already walked away from.
   */
  useFocusEffect(useCallback(() => {
    void load();
    return () => refreshTracker.current.invalidate();
  }, [load]));

  async function switchMode(target: AppMode) {
    if (!player || modeSaving) return;
    setModeSaving(true);
    setModeError(null);
    try {
      const saved = await api.updateProfile({ appMode: target });
      setPlayer(saved);
      setAppMode(saved.appMode ?? target);
    } catch (cause) {
      if (isSignedOut(cause)) {
        setPlayer(null);
        setSignedOut(true);
        return;
      }
      setModeError(cause instanceof ApiClientError && cause.code === 'forbidden'
        ? modeSwitchRefusal()
        : 'Could not switch mode.');
    } finally {
      setModeSaving(false);
    }
  }

  const state = tabScreenState({ loading, signedOut, hasError: error !== null });

  if (state === 'loading') {
    return <CenteredLoadingScreen label="Loading player card…" />;
  }

  return (
    <Screen
      wideLayout
      contentStyle={!wideWeb ? styles.compactContent : undefined}
      leadingControl={!wideWeb ? <View testID="profile-actions" style={styles.headerActions}>
        {player && <ActionButton label="Account" tone="secondary" style={styles.headerAction}
          onPress={() => router.push('/account')} />}
        <ActionButton label="Feedback" accessibilityLabel="Send feedback" tone="secondary" style={styles.headerAction}
          labelStyle={styles.feedbackLabel}
          onPress={() => router.push('/feedback')} />
      </View> : undefined}
      wideContext={player ? (
        <ProfileWideContext
          profile={player}
          mode={player.appMode ?? 'playing'}
          modeDisabled={modeSaving}
          modeSaving={modeSaving}
          showAccount
          showReliability
          showTour
          onSwitchMode={(target) => { void switchMode(target); }}
        />
      ) : undefined}>
      {wideWeb && <FeedbackEntry placement="profile" />}
      {/* The caption only introduces the empty and error states. When the card is real the
          jersey is the first thing on screen and introduces itself, so the label would just
          be a smaller, weaker restatement of the shirt below it. */}
      {!player && (
        <ThemedText type="caption" themeColor="primary">
          PLAYER CARD
        </ThemedText>
      )}

      {state === 'signed-out' && (
        <>
          <ThemedText type="section">You&rsquo;re signed out</ThemedText>
          <ThemedText themeColor="textSecondary">
            This card is your record — who you played with, and how often you actually turned
            up. It needs an account to be yours.
          </ThemedText>
          <ActionButton label="Sign in" onPress={() => router.push('/sign-in')} />
        </>
      )}

      {state === 'error' && error && (
        <>
          <ThemedText themeColor="warning">{error}</ThemedText>
          <ActionButton label="Try again" onPress={load} />
        </>
      )}

      {player && (
        <>
          <FirstVisitHint id="profile" />

          {player.jerseyNo === null ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Pick your shirt number"
              onPress={() => router.push('/account' as never)}>
              <JerseyCard player={player} isOwn />
            </Pressable>
          ) : (
            <JerseyCard player={player} isOwn />
          )}

          <RatingCrest player={player} nameShown={false} reliabilityShown={!wideWeb} />

          <View style={styles.stats}>
            <StatTile label="Turning up" value={showRateCopy(player.showRate, player.matchesPlayed)} />
            <StatTile label="Timing" value={punctualityCopy(player.punctualityMinutes)} />
            <StatTile label="MVP awards" value={String(player.mvpAwards ?? 0)} />
          </View>
          <InviteCodeSection />

          {modeError && (
            <ThemedText accessibilityRole="alert" themeColor="warning">{modeError}</ThemedText>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  compactContent: { gap: Spacing.two },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  headerAction: { paddingHorizontal: Spacing.two },
  feedbackLabel: { fontSize: 14, fontWeight: '500', letterSpacing: 0, textTransform: 'none' },
  stats: { flexDirection: 'row', gap: Spacing.two },
});
