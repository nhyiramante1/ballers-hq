import { APP_NAME } from '@campus-ball/shared/config';
import type { Competition } from '@campus-ball/shared/contract';
import { router, useFocusEffect } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { FORMAT_ICONS, FormatCard, KnockoutArt, LeagueArt } from '@/components/organiser/format-card';
import { CompetitionsWideContext } from '@/components/organiser/organiser-wide-context';
import { ThemedText } from '@/components/themed-text';
import { FirstVisitHint } from '@/components/ui/first-visit-hint';
import { ActionButton } from '@/components/ui/action-button';
import { LoadingBall } from '@/components/ui/loading-ball';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTheme } from '@/hooks/use-theme';
import { useWideWebLayout } from '@/hooks/use-wide-web-layout';
import { loadFailureMessage } from '@/view-models/load-failure';
import { competitionStatusProgress, competitionSubtitle } from '@/view-models/competitions';

/**
 * **Competitions — the organiser's second tab (owner, 2026-09-26).**
 *
 * *"Tournament, league and just a basic match that reports results."* The competitions this organiser
 * runs and one way to start another. With none yet, the tab explains the formats by drawing them, so
 * the first visit teaches and every later visit is just the list.
 *
 * **A server without competitions** (the methods are optional until C2 is deployed) shows the
 * explainer and no list, rather than an error about something the organiser never asked for.
 */
export default function CompetitionsTab() {
  const api = useMatchApi();
  const wideWeb = useWideWebLayout();
  const [competitions, setCompetitions] = useState<Competition[] | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(() => {
    if (!api.listCompetitions) { setCompetitions([]); return; }
    setError(null);
    api.listCompetitions().then(setCompetitions, (cause: unknown) => setError(cause));
  }, [api]);

  // Refetched on focus: coming back from a competition should show the status it now has.
  useFocusEffect(load);

  const empty = competitions !== null && competitions.length === 0;

  return (
    <Screen
      wideLayout
      wideContext={competitions !== null ? <CompetitionsWideContext competitions={competitions} /> : undefined}>
      <ThemedText type="caption" themeColor="primary">{APP_NAME.toUpperCase()} · ORGANISING</ThemedText>
      <ThemedText type="section" accessibilityRole="header">Competitions</ThemedText>
      <FirstVisitHint id="competitions" />

      {competitions === null && error === null && <LoadingBall label="Loading competitions…" />}

      {error !== null && (
        <View style={styles.block}>
          <ThemedText themeColor="warning">{loadFailureMessage(error, 'Could not load your competitions.')}</ThemedText>
          <ActionButton label="Try again" onPress={load} />
        </View>
      )}

      {competitions !== null && competitions.length > 0 && (
        <View style={styles.block}>
          {competitions.map((competition) => (
            <CompetitionRow key={competition.id} competition={competition} />
          ))}
        </View>
      )}

      {competitions !== null && !wideWeb && (
        <ActionButton label="New competition" onPress={() => router.push('/competition/new' as never)} />
      )}

      {empty && (
        <>
          <ThemedText themeColor="textSecondary">
            Run a league or a knockout between squads. The table and the bracket fill in from the results you
            already report.
          </ThemedText>
          <FormatCard title="League" body="Everyone plays everyone. A win is 3 points, a draw 1." art={<LeagueArt />} />
          <FormatCard
            title="Knockout"
            body="Win and go through. A drawn tie needs a winner, and you record it."
            art={<KnockoutArt />}
          />
          <FormatCard
            title="Single match"
            body="One fixture, one result."
            onPress={wideWeb ? undefined : () => router.push('/arrange' as never)}
          />
        </>
      )}
    </Screen>
  );
}

function CompetitionRow({ competition }: { competition: Competition }) {
  const theme = useTheme();
  const waiting = competition.status === 'inviting';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${competition.name}, ${competitionSubtitle(competition)}, ${competitionStatusProgress(competition)}`}
      onPress={() => router.push(`/competition/${competition.id}` as never)}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        pressed && styles.pressed,
      ]}>
      {/* The format's emblem, the one New competition shows — owner, 2026-09-27: the rows looked bland. */}
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.emblem, { backgroundColor: theme.backgroundSelected }]}>
        <SymbolView name={FORMAT_ICONS[competition.format]} size={20} weight="semibold" tintColor={theme.primary} />
      </View>
      <View style={styles.rowCopy}>
        <ThemedText type="smallBold" numberOfLines={1}>{competition.name}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">{competitionSubtitle(competition)}</ThemedText>
      </View>
      <View style={[styles.status, { borderColor: waiting ? theme.warning : theme.border }]}>
        <ThemedText type="small" themeColor={waiting ? 'warning' : 'textSecondary'}>
          {competitionStatusProgress(competition)}
        </ThemedText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.two },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.three,
    borderWidth: 1,
    borderRadius: Radius.lg,
  },
  pressed: { opacity: 0.85 },
  emblem: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  rowCopy: { flex: 1, gap: Spacing.half },
  status: { borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: Spacing.two, paddingVertical: Spacing.half },
});
