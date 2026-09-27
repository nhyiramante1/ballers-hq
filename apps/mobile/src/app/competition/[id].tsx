import type { CompetitionDetail, CompetitionFixture } from '@campus-ball/shared/contract';
import { ApiClientError } from '@campus-ball/shared/mock';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { KnockoutBracket } from '@/components/organiser/knockout-bracket';
import { LeagueTable } from '@/components/organiser/league-table';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { BackButton } from '@/components/ui/back-button';
import { LoadingBall } from '@/components/ui/loading-ball';
import { Screen } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useMatchApi } from '@/hooks/use-match-api';
import { useTheme } from '@/hooks/use-theme';
import { useAppMode } from '@/providers/app-mode-provider';
import {
  canManageCompetition,
  competitionStatusLabel,
  entryTally,
  fixtureResultNote,
  fixtureScore,
  fixturesByRound,
  formatName,
  kickoffLabel,
  knockoutNextStep,
  nextRoundToSchedule,
  cancelledNotice,
  competitionIsOpen,
  squadName,
} from '@/view-models/competitions';
import { loadFailureMessage } from '@/view-models/load-failure';

/**
 * **One competition — the table or the bracket, and the organiser's next job (owner, 2026-09-26).**
 *
 * Top to bottom in the order an organiser needs it: who has answered the invitation (only while
 * that is the open question), the one round that can be scheduled next, then the competition itself
 * — a league's table and its fixtures by round, or a knockout's bracket. Results arrive through each
 * fixture's normal report-and-confirm flow; nothing here enters a score.
 *
 * **Who may act.** C2's `viewer.isOrganizer` answer owns the decision. While this screen is inspected
 * against C1 alone, the mock has no viewer field and falls back to the selected account mode.
 */
export default function CompetitionScreen() {
  const api = useMatchApi();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { appMode } = useAppMode();
  const [detail, setDetail] = useState<CompetitionDetail | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingMatchId, setPendingMatchId] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!api.getCompetition || !id) return;
    setError(null);
    api.getCompetition(id).then(setDetail, (cause: unknown) => setError(cause));
  }, [api, id]);

  useFocusEffect(load);

  async function recordWinner(matchId: string, winnerSquadId: string) {
    if (!api.setCompetitionTiebreak || pendingMatchId) return;
    setPendingMatchId(matchId);
    setActionError(null);
    try {
      setDetail(await api.setCompetitionTiebreak(matchId, { winnerSquadId }));
    } catch (cause) {
      setActionError(cause instanceof ApiClientError ? cause.message : 'That didn’t save. Try again.');
    } finally {
      setPendingMatchId(null);
    }
  }

  if (!detail) {
    return (
      <Screen pinnedHeader={<BackButton />}>
        {error === null
          ? <LoadingBall label="Loading competition…" />
          : (
            <View style={styles.block}>
              <ThemedText themeColor="warning">{loadFailureMessage(error, 'Could not load this competition.')}</ThemedText>
              <ActionButton label="Try again" onPress={load} />
            </View>
          )}
      </Screen>
    );
  }

  const { competition } = detail;
  const canManage = canManageCompetition(detail, appMode);
  const tally = entryTally(competition);
  const next = nextRoundToSchedule(detail);
  const knockoutStep = knockoutNextStep(detail);

  return (
    <Screen pinnedHeader={<BackButton />}>
      <View style={styles.header}>
        <ThemedText type="caption" themeColor="primary">
          {formatName(competition.format).toUpperCase()} · {competitionStatusLabel(competition.status).toUpperCase()}
        </ThemedText>
        <ThemedText type="section" accessibilityRole="header">{competition.name}</ThemedText>
      </View>

      {actionError && <ThemedText accessibilityRole="alert" themeColor="warning">{actionError}</ThemedText>}

      {cancelledNotice(competition) && (
        <ThemedText themeColor="textSecondary">{cancelledNotice(competition)}</ThemedText>
      )}

      {tally.invited > 0 && (
        <View style={styles.block}>
          <ThemedText type="label" themeColor="textSecondary">
            INVITATIONS · {tally.accepted + tally.declined} OF {tally.total} ANSWERED
          </ThemedText>
          <EntryList detail={detail} />
          <ThemedText type="small" themeColor="textSecondary">
            Each squad’s captain answers from their app. You can schedule once everyone has.
          </ThemedText>
        </View>
      )}

      {canManage && competition.format === 'league' && next && (
        <NextRoundCard
          title={`Next: ${next.name} · ${next.pairings.length} fixture${next.pairings.length === 1 ? '' : 's'}`}
          lines={next.pairings.map((pairing) => `${pairing.homeName} v ${pairing.awayName}`)}
          onPress={() => router.push(`/competition/schedule?id=${competition.id}&round=${next.round}` as never)}
          label={`Schedule ${next.name}`}
        />
      )}

      {canManage && competition.format === 'knockout' && knockoutStep && (
        <NextRoundCard
          title={knockoutStep}
          lines={next?.pairings.map((pairing) => `${pairing.homeName} v ${pairing.awayName}`) ?? []}
          onPress={next
            ? () => router.push(`/competition/schedule?id=${competition.id}&round=${next.round}` as never)
            : undefined}
          label={next ? `Schedule ${next.name}` : undefined}
        />
      )}

      {competition.format === 'league' && detail.table && detail.table.length > 0 && (
        <View style={styles.block}>
          <ThemedText type="label" themeColor="textSecondary">TABLE</ThemedText>
          <LeagueTable rows={detail.table} />
          <ThemedText type="small" themeColor="textSecondary">
            Win 3 · Draw 1 · Loss 0. A result counts once it is confirmed.
          </ThemedText>
        </View>
      )}

      {competition.format === 'knockout' && detail.bracket && detail.bracket.length > 0 && (
        <View style={styles.block}>
          <KnockoutBracket
            rounds={detail.bracket}
            fixtures={detail.fixtures}
            canRecordWinner={canManage && competitionIsOpen(competition)}
            pendingMatchId={pendingMatchId}
            onOpenMatch={(matchId) => router.push(`/match/${matchId}` as never)}
            onRecordWinner={(matchId, winner) => { void recordWinner(matchId, winner); }}
          />
        </View>
      )}

      {competition.format === 'league' && detail.fixtures.length > 0 && (
        <View style={styles.block}>
          {fixturesByRound(detail.fixtures).map(({ round, fixtures }) => (
            <View key={round} style={styles.block}>
              <ThemedText type="label" themeColor="textSecondary">ROUND {round}</ThemedText>
              {fixtures.map((fixture) => <FixtureRow key={fixture.matchId} detail={detail} fixture={fixture} />)}
            </View>
          ))}
        </View>
      )}

      {tally.invited === 0 && competition.entries.some((entry) => entry.status === 'declined') && (
        <View style={styles.block}>
          <ThemedText type="label" themeColor="textSecondary">SQUADS</ThemedText>
          <EntryList detail={detail} />
        </View>
      )}
    </Screen>
  );
}

function EntryList({ detail }: { detail: CompetitionDetail }) {
  const theme = useTheme();
  const mark = { accepted: '✓ In', declined: '✕ Out', invited: 'Waiting' } as const;
  return (
    <View style={[styles.list, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      {detail.competition.entries.map((entry, index) => (
        <View
          key={entry.squadId}
          accessible
          accessibilityLabel={`${entry.squadName}: ${entry.status}`}
          style={[styles.entry, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.divider }]}>
          <ThemedText type="small" numberOfLines={1} style={styles.entryName}>{entry.squadName}</ThemedText>
          <ThemedText
            type="smallBold"
            themeColor={entry.status === 'accepted' ? 'primary' : entry.status === 'declined' ? 'textSecondary' : 'warning'}>
            {mark[entry.status]}
          </ThemedText>
        </View>
      ))}
    </View>
  );
}

function NextRoundCard({
  title,
  lines,
  label,
  onPress,
}: {
  title: string;
  lines: string[];
  label?: string;
  onPress?: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundSelected, borderColor: theme.primary }]}>
      <ThemedText type="smallBold">{title}</ThemedText>
      {lines.map((line) => <ThemedText key={line} type="small" themeColor="textSecondary">{line}</ThemedText>)}
      {label && onPress && <ActionButton label={label} onPress={onPress} />}
    </View>
  );
}

function FixtureRow({ detail, fixture }: { detail: CompetitionDetail; fixture: CompetitionFixture }) {
  const theme = useTheme();
  const when = kickoffLabel(fixture.kickoffAt, 'date-time');
  const home = squadName(detail, fixture.homeSquadId);
  const away = squadName(detail, fixture.awaySquadId);
  const note = fixtureResultNote(fixture, { home, away });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${home} against ${away}, ${fixtureScore(fixture)}${note ? `, ${note}` : ''}. ${when} at ${fixture.venueName}`}
      onPress={() => router.push(`/match/${fixture.matchId}` as never)}
      style={({ pressed }) => [
        styles.fixture,
        { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        pressed && styles.pressed,
      ]}>
      <View style={styles.fixtureTeams}>
        <ThemedText type="small" numberOfLines={1} style={styles.fixtureName}>{home}</ThemedText>
        <ThemedText type="smallBold" style={styles.score}>{fixtureScore(fixture)}</ThemedText>
        <ThemedText type="small" numberOfLines={1} style={[styles.fixtureName, styles.right]}>{away}</ThemedText>
      </View>
      <ThemedText type="small" themeColor="textSecondary" style={styles.meta}>
        {note ?? `${when} · ${fixture.venueName}`}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { gap: Spacing.half },
  block: { gap: Spacing.two },
  list: { borderWidth: 1, borderRadius: Radius.lg, paddingHorizontal: Spacing.three },
  entry: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 44 },
  entryName: { flex: 1 },
  card: { gap: Spacing.two, padding: Spacing.three, borderWidth: 2, borderRadius: Radius.lg },
  fixture: { gap: Spacing.one, padding: Spacing.compact, borderWidth: 1, borderRadius: Radius.md },
  pressed: { opacity: 0.85 },
  fixtureTeams: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  fixtureName: { flex: 1 },
  right: { textAlign: 'right' },
  score: { minWidth: 56, textAlign: 'center' },
  meta: { textAlign: 'center' },
});
