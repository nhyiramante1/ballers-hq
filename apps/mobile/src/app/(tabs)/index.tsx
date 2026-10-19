import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { APP_NAME } from '@campus-ball/shared/config';

import { ThemedText } from '@/components/themed-text';
import { ShareMatchButton } from '@/components/match/share-match-button';
import { ActionButton } from '@/components/ui/action-button';
import { StatTile } from '@/components/player/stat-tile';
import { HowItWorks } from '@/components/ui/how-it-works';
import { NewPlayerGuide } from '@/components/ui/new-player-guide';
import { SquadNextMatch } from '@/components/squad/squad-next-match';
import { MatchRowCompact } from '@/components/ui/match-row-compact';
import { CornerActionButton } from '@/components/ui/corner-action-button';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useMatches } from '@/hooks/use-matches';
import { useTheme } from '@/hooks/use-theme';
import { canShareMatch } from '@/lib/share-match';
import { CenteredLoadingScreen } from '@/components/ui/loading-ball';
import { orderMatches, playedOnLabel, recentMatches, statusLabel } from '@/view-models/match';
import { matchAwaitingRating } from '@/view-models/rating';
import { RatingProgress } from '@/components/rating/rating-progress';
import { isSignedOutFailure, loadFailureMessage } from '@/view-models/load-failure';
import { FixturesHome } from '@/components/organiser/fixtures-home';
import { useAppMode } from '@/providers/app-mode-provider';
import { useExperienceMode } from '@/providers/experience-mode-provider';
import { tabScreenState } from '@/view-models/tab-screen-state';
import { homeTitle } from '@/view-models/home-title';
import { homeHighlight } from '@/view-models/home-highlight';
import { PLAYER_STEPS, showsPlayerHowItWorks } from '@/view-models/organiser-home';
import { PullIndicator } from '@/components/ui/pull-indicator';
import { usePullToRefresh } from '@/hooks/use-pull-to-refresh';
import { HomeCheckInCall } from '@/components/match/home-check-in-call';
import { checkInPrompt } from '@/view-models/check-in-prompt';
import { HomeWideContext } from '@/components/home/home-wide-context';
import { useWideWebLayout } from '@/hooks/use-wide-web-layout';
import { HomeResultBanner } from '@/components/home/home-result-banner';
import { YourRunCard } from '@/components/home/your-run-card';
import { latestHomeResult, yourRun } from '@/view-models/home-result-banner';
import { HOME_REVEAL_WINDOW_MS, latestHomeReveal } from '@/view-models/home-reveal';
import { HomeRevealNotice } from '@/components/home/home-reveal-notice';
import { HomeMatchTimeline } from '@/components/home/home-match-timeline';
import { homeTimelineNeedsRefresh, latestFinishedTimeline } from '@/view-models/home-match-timeline';
import { useHomeTimelineClock } from '@/hooks/use-home-timeline-clock';
import { HomeRedesignPreview } from '@/dev/home-redesign-preview';
import type { HomeDesignScene } from '@/dev/home-redesign-fixtures';

/**
 * **The first tab follows the account's mode — owner, 2026-09-26.** Organising shows Fixtures;
 * playing shows Home. A wrapper rather than an early return inside `HomeScreen`, so switching mode
 * swaps whole components instead of changing which hooks one component calls.
 */
export default function FirstTab() {
  const { appMode } = useAppMode();
  const { homeDesign, scene } = useLocalSearchParams<{ homeDesign?: string; scene?: string }>();
  if (__DEV__ && (homeDesign === 'a' || homeDesign === 'b')) {
    const fixtureScene: HomeDesignScene = scene === 'intra' || scene === 'unplayed' || scene === 'history' ? scene : 'squad';
    return <HomeRedesignPreview option={homeDesign} scene={fixtureScene} />;
  }
  return appMode === 'organizing' ? <FixturesHome /> : <HomeScreen />;
}

export function HomeScreen() {
  const { browseAsGuest } = useExperienceMode();
  const theme = useTheme();
  const { matches, viewer, viewerId, loading, error, refresh, setRsvp } = useMatches();
  const pull = usePullToRefresh(refresh);
  const wideWeb = useWideWebLayout();
  const signedOut = isSignedOutFailure(error);
  const ordered = orderMatches(matches);
  const next = ordered[0];
  const rest = ordered.slice(1);
  const recent = recentMatches(matches);
  const awaitingRating = matchAwaitingRating(recent);
  const highlight = homeHighlight(viewer, matches, recent.length > 0);
  const homeResult = latestHomeResult(matches, Boolean(next));
  const [now, setNow] = useState(() => new Date());
  const timelineNow = useHomeTimelineClock(refresh, homeTimelineNeedsRefresh(matches, now));
  const finishedTimeline = latestFinishedTimeline(matches, timelineNow);
  const resultTimeline = (matchId: string) => finishedTimeline?.id === matchId
    ? <HomeMatchTimeline match={finishedTimeline} now={timelineNow} showMatch /> : undefined;
  useEffect(() => { setNow(new Date()); }, [matches]);
  const homeReveal = latestHomeReveal(matches, now);
  const revealExpiresAt = homeReveal?.ratingsRevealedAt ? Date.parse(homeReveal.ratingsRevealedAt) + HOME_REVEAL_WINDOW_MS : null;
  useEffect(() => {
    if (revealExpiresAt === null) return;
    const timeout = setTimeout(() => setNow(new Date()), Math.max(0, revealExpiresAt - Date.now()));
    return () => clearTimeout(timeout);
  }, [revealExpiresAt]);
  const run = yourRun(viewer, matches);
  const state = tabScreenState({ loading, signedOut, hasError: error !== null });
  /**
   * **Near the top, not under Recent (owner, 2026-10-13: "rate players shouldn't be that low").**
   * The rating window is only open for a day and it feeds the result card and the reveal, so the
   * prompt sits under the check-in call (the one live action) and above everything else.
   */
  const ratePrompt = awaitingRating ? (
    <View style={[styles.ratePrompt, { borderColor: theme.primary, backgroundColor: theme.backgroundSelected }]}>
      <ThemedText type="smallBold" themeColor="primary">RATE YOUR TEAMMATES</ThemedText>
      <ThemedText numberOfLines={2}>
        You have not rated {playedOnLabel(awaitingRating.kickoffAt, awaitingRating.squad.timezone)} at {awaitingRating.venue.name}.
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Ratings are anonymous and take a moment.
      </ThemedText>
      <RatingProgress count={awaitingRating.viewer.ratingsReceivedCount} />
      <ActionButton
        label="Rate players"
        accessibilityLabel={`Rate teammates from the match at ${awaitingRating.venue.name}`}
        onPress={() => router.push(`/rate/${awaitingRating.id}` as never)}
      />
    </View>
  ) : null;

  if (state === 'loading') {
    return <CenteredLoadingScreen label="Loading matches…" />;
  }

  return (
    <Screen
      scrollProps={pull.scrollProps}
      wideLayout
      wideContext={next
        ? <HomeWideContext match={next} following={rest[0] ?? null} viewerId={viewerId} />
        : homeResult && run ? <YourRunCard run={run} /> : undefined}>
      <PullIndicator stage={pull.stage} />
      <ThemedText type="caption" themeColor="primary">{APP_NAME.toUpperCase()}</ThemedText>
      <View style={styles.titleRow}>
        <ThemedText type="section" numberOfLines={1} style={styles.playerName}>
          {homeTitle(viewer)}
        </ThemedText>
        {/*
          Calling a new ball belongs here, not in the hero's button stack. Those buttons
          act on the next match; this changes which match the screen is about. In the
          corner it is permanently outside that group, and it stays in one place whatever
          state the screen is in — which the previous bottom-of-screen placement did not,
          since it moved as the content above it grew.
        */}
        {next && (
          <CornerActionButton
            glyph="+"
            label="NEW MATCH"
            accessibleLabel="Call a new match"
            onPress={() => router.push('/create' as never)}
          />
        )}
      </View>
      {state === 'ready' && homeReveal && <HomeRevealNotice match={homeReveal} viewer={viewer} />}
      {state === 'ready' && matches.filter(match => match.status === 'completed' &&
        checkInPrompt(match, new Date()) !== null).map(match => (
        <HomeCheckInCall key={match.id} match={match} />
      ))}
      {/*
        The third of three screens to get this, and the last. CV-13 answered it for the
        profile tab, CB-21's brief caught that squad and home were still offering a retry
        against a 401, and Claude OG closed squad. Retrying an absent session fails
        identically forever while hiding the one thing that would work.

        `useMatches` exposes the real `ApiClientError` rather than a string, so this needs
        nothing from the hook — which is Codex's file.
      */}
      {state === 'signed-out' && (
        <View style={styles.empty}>
          <ThemedText themeColor="textSecondary">
            Your next ball is whatever the squad has called. Sign in to see it.
          </ThemedText>
          <ActionButton label="Sign in" onPress={() => router.push('/sign-in' as never)} />
          <ActionButton label="Browse the demo app" tone="secondary" onPress={browseAsGuest} />
        </View>
      )}
      {/* Said, not just offered. This was a bare button with no text: a failed load
          rendered an orange "Try again" and nothing explaining what had gone wrong,
          which is how a signed-out session looked indistinguishable from a dead
          network. The message now carries the cause. */}
      {state === 'error' && (
        <View style={styles.empty}>
          <ThemedText themeColor="warning">{loadFailureMessage(error, 'Could not load your matches.')}</ThemedText>
          {/*
            **`primary`, not `warning` — CV-80 finding 2 in its smallest form.** The line above is
            `warning` because an error happened; this button was borrowing that colour and so read
            as *part of* the failure rather than the way out of it. Three of the five "Try again"
            buttons in this app are already primary, so this was the outlier rather than the rule.
          */}
          <ActionButton label="Try again" onPress={refresh} />
        </View>
      )}
      {state === 'ready' && !next && (
        <View style={styles.empty}>
          {/*
            Owner copy change 2026-08-24. "No ball called yet" described the absence of an
            action; "No matches upcoming" describes the absence of the thing a person actually
            came to look for. The distinction matters on the one screen somebody opens to find
            out whether they are playing this week.
          */}
          {ratePrompt}
          {homeReveal && <HomeResultBanner match={homeReveal} timeline={resultTimeline(homeReveal.id)} />}
          <ThemedText type="section">No matches upcoming</ThemedText>
          {/* No line over the result card (owner, 2026-10-14); the prompt stays for an empty Home. */}
          {!homeResult && (
            <ThemedText themeColor="textSecondary">Set a venue, time, and threshold to get the squad moving.</ThemedText>
          )}
          {homeResult ? (
            <>
              {/* With no upcoming match this is Home's lead card, not a thumbnail strip.
                  Let the artwork use the whole main column on desktop as it does on phones. */}
              {homeResult.id !== homeReveal?.id && <HomeResultBanner match={homeResult} timeline={resultTimeline(homeResult.id)} />}
              {!wideWeb && run && <YourRunCard run={run} />}
            </>
          ) : !homeReveal ? (
            <>
              <ActionButton label="Call for a match" onPress={() => router.push('/create' as never)} />
          {/*
            CV-124. The third way into `/squads`. **Deliberately secondary and deliberately real** —
            `page.tsx`'s docblock and QUESTIONS §5 both hold that a dead call-to-action is worse
            than no button, and this points at a screen that genuinely searches, joins and creates.
            Below the primary action, because somebody with a squad wants to call a match and
            somebody without one is the reason this row exists.
          */}
          <ActionButton
            label="Find a squad"
            tone="secondary"
            accessibilityLabel="Find a squad to join or create a new one"
            onPress={() => router.push('/squads' as never)}
          />
          {/*
            Below the actions, never above them — someone who knows the app wants the button. #12
            (owner, 2026-09-26): the made-up example match read as a real one, so a drawing of how it
            works replaces it, and it stops showing once the player has a few matches behind them.
          */}
          {showsPlayerHowItWorks(viewer) && <HowItWorks steps={PLAYER_STEPS} />}
          {/* 1.5 (owner, 2026-09-28): a few more drawings below the strip, for the same newcomers. */}
          {showsPlayerHowItWorks(viewer) && <NewPlayerGuide />}
          {/* L6 (owner, 2026-09-27): once past the drawing, an experienced player's empty Home shows
              their last match or their record, alternating by day — never an empty screen. */}
          {highlight?.kind === 'last-match' && (
            <View style={styles.highlight}>
              <ThemedText type="label" themeColor="textSecondary">YOUR LAST MATCH</ThemedText>
              <MatchRowCompact match={highlight.match} onPress={() => router.push(`/match/${highlight.match.id}` as never)} />
            </View>
          )}
          {highlight?.kind === 'record' && (
            <View style={styles.highlight}>
              <ThemedText type="label" themeColor="textSecondary">YOUR RECORD</ThemedText>
              <View style={styles.stats}>
                {highlight.stats.map((stat) => <StatTile key={stat.label} label={stat.label} value={stat.value} />)}
              </View>
            </View>
          )}
            </>
          ) : null}
        </View>
      )}
      {next && (
        <View style={styles.hero}>
          {!wideWeb && <HomeCheckInCall match={next} />}
          {ratePrompt}
          <SquadNextMatch
            match={next}
            viewerId={viewerId}
            wideHome={wideWeb}
            showTimeline
            onRsvpChange={(input) => { void setRsvp(next.id, input); }}
            onPress={() => router.push(`/match/${next.id}` as never)}
          />
          <ActionButton label="View match" onPress={() => router.push(`/match/${next.id}` as never)} />
          {canShareMatch(next) && <ShareMatchButton match={next} />}
          {homeReveal && <HomeResultBanner match={homeReveal} timeline={resultTimeline(homeReveal.id)} />}
          {homeResult && homeResult.id !== homeReveal?.id && <HomeResultBanner match={homeResult} compact timeline={resultTimeline(homeResult.id)} />}
        </View>
      )}
      {rest.length > 0 && (
        <View style={styles.upcoming}>
          <ThemedText type="section">Also coming up</ThemedText>
          {rest.map((match) => (
            <MatchRowCompact key={match.id} match={match} onPress={() => router.push(`/match/${match.id}` as never)} />
          ))}
        </View>
      )}
      {/*
        CV-52. Last on the screen, below anything upcoming, because home exists to answer
        whether there is a ball on and this answers what happened at the last one. Above the
        upcoming list it would answer the second question first.

        Rendered even when `next` is absent and the empty state is showing. That reads oddly
        for a moment and it is the honest arrangement: "No matches upcoming" is a true statement
        about the future, and it stays true while a match you played this morning is still
        rateable. The web half needed a real fix for the same situation — `FirstBallPanel`
        claims you have never played, which a recent match falsifies.
      */}
      {recent.length > 0 && (
        <View style={styles.upcoming}>
          <ThemedText type="section">Recent</ThemedText>
          {/*
            **CV-131. Rating was reachable only by tapping an unlabelled icon on a row.**

            Stated here rather than as a popup — the owner's choice, and the better one: a popup
            arrives when somebody is not thinking about the match, while this sits exactly where
            they are already looking at it.

            **Primary, not warning.** An unrated match is an action available, not a problem, and
            `DESIGN_DIRECTION.md` reserves amber for risk. Prominence comes from the panel, the
            weight and a real button.

            **The copy never claims the rating moves anything.** `MIN_RATERS_TO_APPLY` is 2 and
            rating is optional, so one person's rating often changes no number at all — the same
            line `rate/[id].tsx` already holds, which says a rating was *recorded* and never that
            something shifted.
          */}
          {recent.map((match) => (
            <MatchRowCompact key={match.id} match={match} onPress={() => router.push(`/match/${match.id}` as never)} />
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { gap: Spacing.three },
  empty: { gap: Spacing.three },
  highlight: { gap: Spacing.two },
  stats: { flexDirection: 'row', gap: Spacing.two },
  upcoming: { gap: Spacing.two },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  playerName: { flex: 1, minWidth: 0 },
  ratePrompt: { gap: Spacing.two, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.three },
});
