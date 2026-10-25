import { APP_NAME } from '@campus-ball/shared/config';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { FeedbackEntry } from '@/components/ui/feedback-entry';
import { CornerActionButton } from '@/components/ui/corner-action-button';
import { HowItWorks } from '@/components/ui/how-it-works';
import { CenteredLoadingScreen } from '@/components/ui/loading-ball';
import { MatchRowCompact } from '@/components/ui/match-row-compact';
import { Screen } from '@/components/ui/screen';
import { FixturesWideContext } from '@/components/organiser/organiser-wide-context';
import { Spacing } from '@/constants/theme';
import { useMatches } from '@/hooks/use-matches';
import { useHomeOgReveal } from '@/hooks/use-home-og-reveal';
import { RecruitingAnnouncement } from '@/components/referrals/recruiting-announcement';
import { RecruitingHomeEntry } from '@/components/referrals/recruiting-home-entry';
import { useWideWebLayout } from '@/hooks/use-wide-web-layout';
import { isSignedOutFailure, loadFailureMessage } from '@/view-models/load-failure';
import { fixtureSections, hasAnyFixture, ORGANISER_STEPS } from '@/view-models/organiser-home';
import { tabScreenState } from '@/view-models/tab-screen-state';

/**
 * **Fixtures — the organiser's first tab (owner, 2026-09-26).**
 *
 * The organiser's Home: the fixtures they run, nothing a player's Home carries (no RSVP, no lineup,
 * no "your next ball"). Arrange sits in the same corner as a player's "New match", so the two modes
 * put their one creating action in the same place. Empty, it shows how the job works in three steps
 * and the two ways to start; once a fixture exists, the steps are gone and the list is the screen.
 */
export function FixturesHome() {
  const { matches, viewer, loading, error, refresh } = useMatches();
  useHomeOgReveal(viewer);
  const wideWeb = useWideWebLayout();
  const state = tabScreenState({ loading, signedOut: isSignedOutFailure(error), hasError: error !== null });
  const sections = fixtureSections(matches);

  if (state === 'loading') return <CenteredLoadingScreen label="Loading fixtures…" />;

  return (
    <Screen wideLayout wideContext={state === 'ready' ? <FixturesWideContext sections={sections} /> : undefined}>
      <RecruitingHomeEntry profile={viewer} fallback={<ThemedText type="caption" themeColor="primary">{APP_NAME.toUpperCase()} · ORGANISING</ThemedText>} />
      <View style={styles.titleRow}>
        <ThemedText type="section" accessibilityRole="header" style={styles.title}>Fixtures</ThemedText>
        {hasAnyFixture(sections) && !wideWeb && (
          <CornerActionButton
            glyph="+"
            label="ARRANGE"
            accessibleLabel="Arrange a fixture"
            onPress={() => router.push('/arrange' as never)}
          />
        )}
      </View>

      {(state === 'error' || state === 'signed-out') && (
        <View style={styles.block}>
          <ThemedText themeColor="warning">{loadFailureMessage(error, 'Could not load your fixtures.')}</ThemedText>
          <ActionButton label="Try again" onPress={refresh} />
        </View>
      )}

      {state === 'ready' && !hasAnyFixture(sections) && (
        <View style={styles.block}>
          <ThemedText style={styles.emptyHeading}>Run your first fixture</ThemedText>
          <ThemedText themeColor="textSecondary">
            Put two squads on a pitch. You run it; you do not need to play in it.
          </ThemedText>
          <HowItWorks steps={ORGANISER_STEPS} />
          {!wideWeb && (
            <>
              <ActionButton label="Arrange a fixture" onPress={() => router.push('/arrange' as never)} />
              <ActionButton
                label="Start a league or knockout"
                tone="secondary"
                onPress={() => router.push('/competitions' as never)}
              />
            </>
          )}
        </View>
      )}

      {state === 'ready' && (
        <>
          <FixtureList title="Waiting on squads" matches={sections.waiting} />
          <FixtureList title="Coming up" matches={sections.upcoming} />
          <FixtureList title="Recent results" matches={sections.played} />
        </>
      )}
      <FeedbackEntry placement="home" />
      <RecruitingAnnouncement profile={viewer} />
    </Screen>
  );
}

function FixtureList({ title, matches }: { title: string; matches: ReturnType<typeof useMatches>['matches'] }) {
  if (matches.length === 0) return null;
  return (
    <View style={styles.block}>
      <ThemedText type="label" themeColor="textSecondary">{title.toUpperCase()}</ThemedText>
      {matches.map((match) => (
        <MatchRowCompact
          key={match.id}
          match={match}
          onPress={() => router.push(`/match/${match.id}` as never)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  title: { flexShrink: 1 },
  emptyHeading: { fontWeight: '800' },
  block: { gap: Spacing.compact },
});
