import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { APP_NAME } from '@campus-ball/shared/config';

import { ThemedText } from '@/components/themed-text';
import { ShareMatchButton } from '@/components/match/share-match-button';
import { ActionButton } from '@/components/ui/action-button';
import { FeedbackEntry } from '@/components/ui/feedback-entry';
import { StatTile } from '@/components/player/stat-tile';
import { HowItWorks } from '@/components/ui/how-it-works';
import { NewPlayerGuide } from '@/components/ui/new-player-guide';
import { SquadNextMatch } from '@/components/squad/squad-next-match';
import { MatchRowCompact } from '@/components/ui/match-row-compact';
import { CornerActionButton } from '@/components/ui/corner-action-button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useMatches } from '@/hooks/use-matches';
import { useHomeOgReveal } from '@/hooks/use-home-og-reveal';
import { RecruitingAnnouncement } from '@/components/referrals/recruiting-announcement';
import { RecruitingHomeEntry } from '@/components/referrals/recruiting-home-entry';
import { useTheme } from '@/hooks/use-theme';
import { canShareMatch } from '@/lib/share-match';
import { CenteredLoadingScreen } from '@/components/ui/loading-ball';
import { orderMatches } from '@/view-models/match';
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
import { HomeHistoryList } from '@/components/home/home-history-list';
import { hasPlayedEvidence, homeHistory } from '@/view-models/home-history';
import { HomeResultBanner } from '@/components/home/home-result-banner';
import { YourRunCard } from '@/components/home/your-run-card';
import { latestHomeResult, yourRun } from '@/view-models/home-result-banner';
import { HOME_REVEAL_WINDOW_MS, latestHomeReveal, newerMatchHasKickedOff } from '@/view-models/home-reveal';
import { HomeRevealNotice } from '@/components/home/home-reveal-notice';
import { MatchRatingCard } from '@/components/rating/match-rating-card';
import { useRevealSeen } from '@/hooks/use-reveal-seen';
import { HomeMatchTimeline } from '@/components/home/home-match-timeline';
import { homeTimelineNeedsRefresh, latestFinishedTimeline } from '@/view-models/home-match-timeline';
import { useHomeTimelineClock } from '@/hooks/use-home-timeline-clock';
import { HomeImplementationPreview } from '@/dev/home-implementation-preview';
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
  if (__DEV__ && homeDesign === 'implementation') {
    const fixtureScene: HomeDesignScene = scene === 'intra' || scene === 'unplayed' || scene === 'history' ? scene : 'squad';
    return <HomeImplementationPreview scene={fixtureScene}><HomeScreen /></HomeImplementationPreview>;
  }
  if (__DEV__ && (homeDesign === 'a' || homeDesign === 'b')) {
    const fixtureScene: HomeDesignScene = scene === 'intra' || scene === 'unplayed' || scene === 'history' ? scene : 'squad';
    return <HomeRedesignPreview option={homeDesign} scene={fixtureScene} />;
  }
  return appMode === 'organizing' ? <FixturesHome /> : <HomeScreen />;
}

export function HomeScreen() {
  const { browseAsGuest } = useExperienceMode();
  const theme = useTheme();
  const { matches, details, ensureDetails, viewer, viewerId, loading, error, refresh, setRsvp } = useMatches();
  useHomeOgReveal(viewer);
  const pull = usePullToRefresh(refresh);
  const wideWeb = useWideWebLayout();
  const signedOut = isSignedOutFailure(error);
  const ordered = orderMatches(matches);
  const next = ordered[0];
  const rest = ordered.slice(1);
  const recent = homeHistory(matches);
  const highlight = homeHighlight(viewer, matches, recent.length > 0);
  const [now, setNow] = useState(() => new Date());
  const shouldPollHome = useCallback((at: Date) => homeTimelineNeedsRefresh(matches, at), [matches]);
  const timelineNow = useHomeTimelineClock(refresh, shouldPollHome);
  const finishedTimeline = latestFinishedTimeline(matches.filter(hasPlayedEvidence), timelineNow);
  const homeResult = latestHomeResult(matches, Boolean(next), timelineNow);
  const resultTimeline = (matchId: string) => finishedTimeline?.id === matchId
    ? <HomeMatchTimeline match={finishedTimeline} now={timelineNow} showMatch /> : undefined;
  useEffect(() => { setNow(new Date()); }, [matches]);
  const homeReveal = latestHomeReveal(matches, timelineNow > now ? timelineNow : now);
  const revealSeen = useRevealSeen(viewerId, homeReveal?.id ?? null);
  const lowerReveal = homeReveal && (revealSeen === true || newerMatchHasKickedOff(matches, homeReveal, timelineNow));
  /**
   * #279 fix 1. Home runs on summaries; these three are the only matches it draws detail for, and
   * `homeDetailIds` loads the same three. Looked up by id rather than by position, so a reorder
   * between loads cannot hand the pitch another match's roster.
   */
  const nextDetail = next ? details.get(next.id) ?? null : null;
  const revealDetail = homeReveal ? details.get(homeReveal.id) ?? null : null;
  // The result card's version stamp is only reliable on the detail (#300 review).
  const resultDetail = homeResult ? details.get(homeResult.id) ?? null : null;
  const nextId = next?.id;
  const revealId = homeReveal?.id;
  const resultId = homeResult?.id;
  useEffect(() => { ensureDetails([nextId, revealId, resultId]); }, [ensureDetails, nextId, revealId, resultId]);
  const promoteRating = homeResult && homeResult.viewer.canRate && !homeResult.viewer.hasRatedTeammates
    && homeResult.viewer.ratingsGiven.length === 0;
  const revealExpiresAt = homeReveal?.ratingsRevealedAt ? Date.parse(homeReveal.ratingsRevealedAt) + HOME_REVEAL_WINDOW_MS : null;
  useEffect(() => {
    if (revealExpiresAt === null) return;
    const timeout = setTimeout(() => setNow(new Date()), Math.max(0, revealExpiresAt - Date.now()));
    return () => clearTimeout(timeout);
  }, [revealExpiresAt]);
  const run = yourRun(viewer, matches);
  const state = tabScreenState({ loading, signedOut, hasError: error !== null });
  // #290 moves the same unrated card, not a second copy, into the action area.
  if (state === 'loading') return <CenteredLoadingScreen label="Loading matches…" />;

  const prompts = <View style={styles.hero}>
    {next && <HomeCheckInCall match={next} />}
    {matches.filter(match => match.status === 'completed' && checkInPrompt(match, timelineNow) !== null)
      .map(match => <HomeCheckInCall key={match.id} match={match} />)}
    {promoteRating && <MatchRatingCard match={homeResult} />}
  </View>;

  return (
    <Screen scrollRef={pull.scrollRef} scrollProps={pull.scrollProps} wideLayout
      leadingControl={<View testID="home-header" style={styles.titleRow}>
        <View style={styles.identity}>
          <RecruitingHomeEntry profile={viewer} fallback={<ThemedText type="caption" themeColor="primary">{APP_NAME.toUpperCase()}</ThemedText>} />
          <ThemedText type="section" numberOfLines={1}>{homeTitle(viewer)}</ThemedText>
        </View>
        {state === 'ready' && <CornerActionButton glyph="+" label="NEW MATCH" accessibleLabel="Call a new match"
          onPress={() => router.push('/create' as never)} />}
      </View>}
      wideContext={state === 'ready' ? <View style={styles.hero}>
        {prompts}
        {nextDetail && <HomeWideContext match={nextDetail} following={rest[0] ?? null} viewerId={viewerId} showCheckIn={false} />}
        {run && <YourRunCard run={run} />}
      </View> : undefined}>
      <PullIndicator stage={pull.stage} />
      {state === 'signed-out' && <View style={styles.empty}>
        <ThemedText themeColor="textSecondary">Your next ball is whatever the squad has called. Sign in to see it.</ThemedText>
        <ActionButton label="Sign in" onPress={() => router.push('/sign-in' as never)} />
        <ActionButton label="Browse the demo app" tone="secondary" onPress={browseAsGuest} />
      </View>}
      {state === 'error' && <View style={styles.empty}>
        <ThemedText themeColor="warning">{loadFailureMessage(error, 'Could not load your matches.')}</ThemedText>
        <ActionButton label="Try again" onPress={refresh} />
      </View>}
      {state === 'ready' && <>
        {!wideWeb && prompts}
        {next ? <View testID="home-current-match" style={styles.hero}>
          <ThemedText type="label" themeColor="textSecondary">{next.status === 'live' ? 'PLAYING NOW' : 'NEXT MATCH'}</ThemedText>
          {/* The only Home consumer that needs detail: it draws the pitch, so it reads
              players and lineup. Everything else on this screen runs on summaries — #279 fix 1. */}
          {nextDetail && <SquadNextMatch match={nextDetail} viewerId={viewerId} wideHome={wideWeb} showTimeline
            onRsvpChange={(input) => { void setRsvp(next.id, input); }}
            onPress={() => router.push(`/match/${next.id}` as never)} />}
          <ActionButton label="View match" onPress={() => router.push(`/match/${next.id}` as never)} />
          {canShareMatch(next) && <ShareMatchButton match={next} />}
        </View> : <View style={styles.empty}>
          <ThemedText type="section">No matches upcoming</ThemedText>
          {!homeResult && <>
            <ThemedText themeColor="textSecondary">Set a venue, time, and threshold to get the squad moving.</ThemedText>
            <ActionButton label="Call for a match" onPress={() => router.push('/create' as never)} />
            <ActionButton label="Find a squad" tone="secondary" accessibilityLabel="Find a squad to join or create a new one" onPress={() => router.push('/squads' as never)} />
            {showsPlayerHowItWorks(viewer) && <><HowItWorks steps={PLAYER_STEPS} /><NewPlayerGuide /></>}
            {highlight?.kind === 'record' && <View style={styles.highlight}>
              <ThemedText type="label" themeColor="textSecondary">YOUR RECORD</ThemedText>
              <View style={styles.stats}>{highlight.stats.map(stat => <StatTile key={stat.label} label={stat.label} value={stat.value} />)}</View>
            </View>}
          </>}
        </View>}
        {rest.length > 0 && <View style={styles.upcoming}>
          <ThemedText type="section">Also coming up</ThemedText>
          {rest.map(match => <MatchRowCompact key={match.id} match={match} onPress={() => router.push(`/match/${match.id}` as never)} />)}
        </View>}
        {revealDetail && revealSeen !== null && !lowerReveal && <HomeRevealNotice match={revealDetail} viewer={viewer} />}
        {homeResult && <View style={styles.hero}>
          <ThemedText type="label" themeColor="textSecondary">LATEST PLAYED</ThemedText>
          <HomeResultBanner match={resultDetail ?? homeResult} timeline={resultTimeline(homeResult.id)} showRatingCard={!promoteRating} />
        </View>}
        {revealDetail && revealSeen !== null && lowerReveal && <HomeRevealNotice match={revealDetail} viewer={viewer} />}
        <HomeHistoryList matches={homeHistory(matches, homeResult?.id)} />
        {!wideWeb && run && <YourRunCard run={run} />}
      </>}
      <FeedbackEntry placement="home" />
      <RecruitingAnnouncement profile={viewer} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  identity: { flex: 1, minWidth: 0, gap: Spacing.half },
  hero: { gap: Spacing.three },
  empty: { gap: Spacing.three },
  highlight: { gap: Spacing.two },
  stats: { flexDirection: 'row', gap: Spacing.two },
  upcoming: { gap: Spacing.two },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
});
