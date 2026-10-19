import type { Competition, MatchSummary } from '@campus-ball/shared/contract';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { MatchRowCompact } from '@/components/ui/match-row-compact';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { RoundToSchedule } from '@/view-models/competitions';
import type { FixtureSections } from '@/view-models/organiser-home';

// #279 fix 1: reads only `result?.status` from each fixture — a summary field.
export function FixturesWideContext({ sections }: { sections: FixtureSections<MatchSummary> }) {
  const needsResult = sections.played.find((match) => match.result?.status === 'unreported') ?? null;
  const waiting = sections.waiting[0] ?? null;

  return (
    <View style={styles.column} accessibilityLabel="Fixtures context">
      {(needsResult || waiting) && (
        <ContextCard label="NEEDS YOU">
          <ThemedText type="smallBold">
            {needsResult ? 'Report a result' : 'Waiting on squads'}
          </ThemedText>
          <MatchRowCompact
            match={needsResult ?? waiting!}
            onPress={() => router.push(`/match/${(needsResult ?? waiting)!.id}` as never)}
          />
        </ContextCard>
      )}
      <OrganiserActions />
    </View>
  );
}

export function CompetitionsWideContext({ competitions }: { competitions: readonly Competition[] }) {
  return (
    <View style={styles.column} accessibilityLabel="Competitions context">
      <ContextCard label="COMPETITIONS">
        <ThemedText type="section">
          {competitions.length} {competitions.length === 1 ? 'competition' : 'competitions'}
        </ThemedText>
        <ThemedText themeColor="textSecondary">Leagues and knockouts you organise.</ThemedText>
      </ContextCard>
      <OrganiserActions />
    </View>
  );
}

export function CompetitionWideContext({
  competitionId,
  next,
  knockoutStep,
}: {
  competitionId: string;
  next: RoundToSchedule | null;
  knockoutStep: string | null;
}) {
  return (
    <View style={styles.column} accessibilityLabel="Competition context">
      <ContextCard label="WHAT’S NEXT">
        {next ? (
          <>
            <ThemedText type="section">Schedule {next.name}</ThemedText>
            <ThemedText themeColor="textSecondary">
              {next.pairings.length} fixture{next.pairings.length === 1 ? '' : 's'} ready for a time and pitch.
            </ThemedText>
            <ContextAction
              label={`Schedule ${next.name}`}
              detail="Choose the kickoff and pitch for every fixture."
              onPress={() => router.push(`/competition/schedule?id=${competitionId}&round=${next.round}` as never)}
            />
          </>
        ) : knockoutStep ? (
          <>
            <ThemedText type="section">{knockoutStep}</ThemedText>
            <ThemedText themeColor="textSecondary">Open a fixture to report or confirm its result.</ThemedText>
          </>
        ) : (
          <>
            <ThemedText type="section">Nothing to schedule</ThemedText>
            <ThemedText themeColor="textSecondary">The table, bracket and rounds stay in the main column.</ThemedText>
          </>
        )}
      </ContextCard>
    </View>
  );
}

function OrganiserActions() {
  return (
    <ContextCard label="ORGANISER ACTIONS">
      <ContextAction
        label="Arrange a fixture"
        detail="Put two squads on a pitch."
        onPress={() => router.push('/arrange' as never)}
      />
      <ContextAction
        label="New competition"
        detail="Start a league or knockout."
        onPress={() => router.push('/competition/new' as never)}
      />
    </ContextCard>
  );
}

function ContextCard({ label, children }: { label: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <ThemedText type="caption" themeColor="primary">{label}</ThemedText>
      {children}
    </View>
  );
}

function ContextAction({ label, detail, onPress }: { label: string; detail: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.action, { borderColor: theme.border }, pressed && styles.pressed]}>
      <View style={styles.actionCopy}>
        <ThemedText type="smallBold">{label}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">{detail}</ThemedText>
      </View>
      <ThemedText type="section" themeColor="primary">›</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  column: { gap: Spacing.three },
  card: { gap: Spacing.two, borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.three },
  action: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderTopWidth: 1,
    paddingTop: Spacing.two,
  },
  actionCopy: { flex: 1, minWidth: 0, gap: Spacing.half },
  pressed: { opacity: 0.78 },
});
