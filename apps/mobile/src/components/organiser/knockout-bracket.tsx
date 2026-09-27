import type { CompetitionFixture, KnockoutRound, KnockoutSide } from '@campus-ball/shared/contract';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { kickoffLabel, tieNeedsWinner } from '@/view-models/competitions';

type Tie = KnockoutRound['ties'][number];

/**
 * **The knockout bracket — owner, 2026-09-26.** Rounds left to right, each tie a small card with its
 * two squads and, once played, the score; the squad that went through is bold. A drawn tie that
 * counts needs a winner, and the owner's rule is that the organiser records it — so that tie carries
 * the one action on this screen that changes the bracket.
 *
 * The bracket's shape is the server's (`KnockoutRound[]`); scores come from the fixture each tie
 * names by `matchId`, never by position.
 */
export function KnockoutBracket({
  rounds,
  fixtures,
  canRecordWinner,
  pendingMatchId,
  onOpenMatch,
  onRecordWinner,
}: {
  rounds: readonly KnockoutRound[];
  fixtures: readonly CompetitionFixture[];
  canRecordWinner: boolean;
  pendingMatchId: string | null;
  onOpenMatch: (matchId: string) => void;
  onRecordWinner: (matchId: string, winnerSquadId: string) => void;
}) {
  return (
    <View style={styles.wrap}>
      {rounds.length > 2 && (
        <ThemedText type="small" themeColor="textSecondary">Swipe across for the later rounds →</ThemedText>
      )}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rounds}>
        {rounds.map((round) => (
          <View key={round.round} style={styles.round}>
            <ThemedText type="label" themeColor="textSecondary">{round.name.toUpperCase()}</ThemedText>
            {/* Each round shares the tallest round's height and spreads its ties evenly, so every tie
                sits level with the two it is fed by — the shape that makes it read as a bracket. */}
            <View style={styles.ties}>
              {round.ties.map((tie, index) => (
                <KnockoutTieCard
                  key={`${round.round}-${tie.matchId ?? index}`}
                  tie={tie}
                  firstRound={round.round === rounds[0]?.round}
                  fixture={tie.matchId ? fixtures.find((fixture) => fixture.matchId === tie.matchId) ?? null : null}
                  canRecordWinner={canRecordWinner}
                  pending={tie.matchId !== null && tie.matchId === pendingMatchId}
                  onOpenMatch={onOpenMatch}
                  onRecordWinner={onRecordWinner}
                />
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

export function KnockoutTieCard({
  tie,
  firstRound,
  fixture,
  canRecordWinner,
  pending,
  onOpenMatch,
  onRecordWinner,
}: {
  tie: Tie;
  firstRound: boolean;
  fixture: CompetitionFixture | null;
  canRecordWinner: boolean;
  pending: boolean;
  onOpenMatch: (matchId: string) => void;
  onRecordWinner: (matchId: string, winnerSquadId: string) => void;
}) {
  const theme = useTheme();
  const [choosing, setChoosing] = useState(false);
  const needsWinner = fixture !== null && tieNeedsWinner('knockout', fixture);
  const result = fixture?.result ?? null;
  const scoreFor = (side: 'home' | 'away') =>
    result && result.outcome !== null && !result.forfeitedSide
      ? (side === 'home' ? result.homeScore : result.awayScore)
      : null;

  return (
    <View style={[styles.tie, { borderColor: needsWinner ? theme.warning : theme.border, backgroundColor: theme.backgroundElement }]}>
      <Pressable
        accessible={fixture !== null}
        accessibilityRole={fixture ? 'button' : undefined}
        accessibilityLabel={fixture && tie.home && tie.away
          ? `Open ${tie.home.squadName} against ${tie.away.squadName}`
          : undefined}
        disabled={fixture === null}
        onPress={() => { if (fixture) onOpenMatch(fixture.matchId); }}
        style={({ pressed }) => [styles.tieSummary, pressed && styles.pressed]}>
        <SideRow side={tie.home} other={tie.away} firstRound={firstRound} score={scoreFor('home')} won={isWinner(tie, tie.home)} />
        <View style={[styles.tieRule, { backgroundColor: theme.divider }]} />
        <SideRow side={tie.away} other={tie.home} firstRound={firstRound} score={scoreFor('away')} won={isWinner(tie, tie.away)} />
        {fixture?.tiebreakWinnerSquadId && (
          <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
            {tie.home?.squadId === fixture.tiebreakWinnerSquadId ? tie.home?.squadName : tie.away?.squadName} went through
          </ThemedText>
        )}
        {fixture && !fixture.result?.outcome && (
          <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
            {kickoffLabel(fixture.kickoffAt, 'day-time')} · {fixture.venueName}
          </ThemedText>
        )}
        {fixture && !fixture.counted && fixture.result?.outcome && (
          <ThemedText type="small" themeColor="textSecondary" style={styles.note}>Waiting to be confirmed</ThemedText>
        )}
        {fixture && <ThemedText type="small" themeColor="primary" style={styles.openMatch}>Open match →</ThemedText>}
      </Pressable>
      {needsWinner && canRecordWinner && tie.home && tie.away && fixture && (
        choosing ? (
          <View style={styles.choose}>
            <ThemedText type="small" themeColor="textSecondary">Who went through?</ThemedText>
            {[tie.home, tie.away].map((side) => (
              <ActionButton
                key={side.squadId}
                label={side.squadName}
                tone="secondary"
                disabled={pending}
                onPress={() => onRecordWinner(fixture.matchId, side.squadId)}
              />
            ))}
          </View>
        ) : (
          <ActionButton label="Record who went through" tone="warning" onPress={() => setChoosing(true)} />
        )
      )}
      {needsWinner && !canRecordWinner && (
        <ThemedText type="small" themeColor="textSecondary" style={styles.note}>Level — the organiser records who went through</ThemedText>
      )}
    </View>
  );
}

function SideRow({
  side,
  other,
  firstRound,
  score,
  won,
}: {
  side: KnockoutSide | null;
  other: KnockoutSide | null;
  firstRound: boolean;
  score: number | null;
  won: boolean;
}) {
  const theme = useTheme();
  const label = side?.squadName ?? (firstRound && other ? 'Bye' : 'To be decided');
  return (
    <View style={styles.side}>
      <ThemedText
        type={won ? 'smallBold' : 'small'}
        themeColor={side ? undefined : 'textSecondary'}
        numberOfLines={1}
        style={styles.sideName}>
        {label}
      </ThemedText>
      {score !== null && (
        <ThemedText type={won ? 'smallBold' : 'small'} style={won ? { color: theme.primary } : undefined}>{score}</ThemedText>
      )}
    </View>
  );
}

function isWinner(tie: Tie, side: KnockoutSide | null): boolean {
  return side !== null && tie.winnerSquadId === side.squadId;
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  rounds: { gap: Spacing.compact, paddingRight: Spacing.three, alignItems: 'stretch' },
  round: { width: 168, gap: Spacing.two },
  ties: { flex: 1, justifyContent: 'space-around', gap: Spacing.two },
  tie: { minHeight: 96, justifyContent: 'center', gap: Spacing.half, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.two, paddingVertical: Spacing.two },
  tieSummary: { gap: Spacing.half },
  tieRule: { height: StyleSheet.hairlineWidth },
  side: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, minHeight: 24 },
  sideName: { flex: 1 },
  note: { fontSize: 12, lineHeight: 16 },
  openMatch: { fontSize: 12, lineHeight: 16 },
  pressed: { opacity: 0.75 },
  choose: { gap: Spacing.one, paddingTop: Spacing.one },
});
