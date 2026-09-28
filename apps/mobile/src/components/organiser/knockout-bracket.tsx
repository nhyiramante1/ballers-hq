import type { CompetitionFixture, KnockoutRound, KnockoutSide, SquadCrestChoice } from '@campus-ball/shared/contract';
import { createContext, Fragment, useContext, useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { SquadCrestMark } from '@/components/squad/squad-crest';
import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { kickoffLabel, tieNeedsWinner } from '@/view-models/competitions';

import {
  BRACKET_HEADER_HEIGHT,
  BRACKET_SLOT_HEIGHT,
  bracketConnectorColors,
  bracketLayout,
  bracketOverflow,
  compactRoundName,
  initialBracketOffset,
} from './knockout-bracket-layout';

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
/** The crest lookup, handed to every side row without threading it through each tie card. */
const BracketCrests = createContext<((squadId: string) => SquadCrestChoice | null) | null>(null);

export function KnockoutBracket({
  rounds,
  fixtures,
  canRecordWinner,
  pendingMatchId,
  onOpenMatch,
  onRecordWinner,
  crestFor,
}: {
  rounds: readonly KnockoutRound[];
  /** L4b (owner, 2026-09-27: "why not have crests in the bracket?"): each squad's crest (C4); initials when null. */
  crestFor?: (squadId: string) => SquadCrestChoice | null;
  fixtures: readonly CompetitionFixture[];
  canRecordWinner: boolean;
  pendingMatchId: string | null;
  onOpenMatch: (matchId: string) => void;
  onRecordWinner: (matchId: string, winnerSquadId: string) => void;
}) {
  const theme = useTheme();
  const scrollRef = useRef<ScrollView>(null);
  const layout = bracketLayout(rounds.length);
  const [viewportWidth, setViewportWidth] = useState(0);
  const [scrollOffset, setScrollOffset] = useState(0);
  const initialOffset = initialBracketOffset(rounds, viewportWidth);
  const overflow = bracketOverflow(layout.contentWidth, viewportWidth, scrollOffset);
  const hint = viewportWidth <= 0
    ? null
    : overflow.left && overflow.right
    ? '← Swipe across →'
    : overflow.left
      ? '← Swipe across for earlier rounds'
      : overflow.right
        ? 'Swipe across for later rounds →'
        : null;

  useEffect(() => {
    if (viewportWidth <= 0) return;
    scrollRef.current?.scrollTo({ x: initialOffset, animated: false });
    setScrollOffset(initialOffset);
  }, [initialOffset, viewportWidth]);

  function trackScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    setScrollOffset(event.nativeEvent.contentOffset.x);
  }

  return (
    <BracketCrests.Provider value={crestFor ?? null}>
    <View style={styles.wrap}>
      {hint && <ThemedText type="small" themeColor="textSecondary">{hint}</ThemedText>}
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        onLayout={(event) => setViewportWidth(event.nativeEvent.layout.width)}
        onScroll={trackScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[styles.rounds, { width: layout.contentWidth }]}>
        {rounds.map((round, roundIndex) => (
          <Fragment key={round.round}>
            {roundIndex > 0 && (
              <ConnectorColumn
                from={rounds[roundIndex - 1]!}
                to={round}
                roundIndex={roundIndex}
                width={layout.connectorWidth}
                divider={theme.divider}
                primary={theme.primary}
              />
            )}
            <View style={[styles.round, { width: layout.columnWidth }]}>
              <ThemedText
                accessibilityLabel={round.name}
                numberOfLines={1}
                type="label"
                themeColor="textSecondary"
                style={styles.roundName}>
                {compactRoundName(round, roundIndex, rounds.length)}
              </ThemedText>
              <View>
                {round.ties.map((tie, index) => (
                  <View
                    key={`${round.round}-${tie.matchId ?? index}`}
                    style={[styles.tieSlot, { height: BRACKET_SLOT_HEIGHT * 2 ** roundIndex }]}>
                    <KnockoutTieCard
                      tie={tie}
                      firstRound={round.round === rounds[0]?.round}
                      fixture={tie.matchId ? fixtures.find((fixture) => fixture.matchId === tie.matchId) ?? null : null}
                      canRecordWinner={canRecordWinner}
                      pending={tie.matchId !== null && tie.matchId === pendingMatchId}
                      onOpenMatch={onOpenMatch}
                      onRecordWinner={onRecordWinner}
                    />
                  </View>
                ))}
              </View>
            </View>
          </Fragment>
        ))}
      </ScrollView>
    </View>
    </BracketCrests.Provider>
  );
}

function ConnectorColumn({
  from,
  to,
  roundIndex,
  width,
  divider,
  primary,
}: {
  from: KnockoutRound;
  to: KnockoutRound;
  roundIndex: number;
  width: number;
  divider: string;
  primary: string;
}) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.connector, { width }]}>
      <View style={styles.connectorHeader} />
      {to.ties.map((tie, index) => {
        const upper = from.ties[index * 2];
        const lower = from.ties[index * 2 + 1];
        const colors = bracketConnectorColors(
          Boolean(upper?.winnerSquadId),
          Boolean(lower?.winnerSquadId),
          divider,
          primary,
        );
        return (
          <View
            key={`${to.round}-${tie.matchId ?? index}-connector`}
            style={{ height: BRACKET_SLOT_HEIGHT * 2 ** roundIndex }}>
            <View style={[styles.connectorUpper, { backgroundColor: colors.upper }]} />
            <View style={[styles.connectorLower, { backgroundColor: colors.lower }]} />
            <View style={[styles.connectorStem, { backgroundColor: colors.joined }]} />
            <View style={[styles.connectorForward, { backgroundColor: colors.joined }]} />
          </View>
        );
      })}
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
  const crestFor = useContext(BracketCrests);
  const crest = side && crestFor ? crestFor(side.squadId) : null;
  const label = side?.squadName ?? (firstRound && other ? 'Bye' : 'To be decided');
  return (
    <View style={styles.side}>
      {/* Real crests only: at 16 px in the compact columns, initials read as stray text beside the name. */}
      {side && crest && <SquadCrestMark name={side.squadName} crest={crest} size={16} />}
      <ThemedText
        type={won ? 'smallBold' : 'small'}
        themeColor={side ? undefined : 'textSecondary'}
        // Two lines, not an ellipsis: the compact columns that fit three rounds at 390 px cut
        // most names to "Riversi…" on one line. Shrinking slightly keeps a whole word such as
        // "Riverside" together when the crest and score share the 390 pt card.
        numberOfLines={2}
        adjustsFontSizeToFit
        minimumFontScale={0.78}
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
  rounds: { alignItems: 'flex-start' },
  round: { flexShrink: 0 },
  roundName: { height: BRACKET_HEADER_HEIGHT, textAlign: 'center' },
  tieSlot: { justifyContent: 'center', paddingVertical: Spacing.one },
  tie: { minHeight: 88, justifyContent: 'center', gap: Spacing.half, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.two, paddingVertical: Spacing.two },
  tieSummary: { gap: Spacing.half },
  tieRule: { height: StyleSheet.hairlineWidth },
  side: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one, minHeight: 24 },
  sideName: { flex: 1, fontSize: 13, lineHeight: 16 },
  note: { fontSize: 12, lineHeight: 16 },
  openMatch: { fontSize: 12, lineHeight: 16 },
  pressed: { opacity: 0.75 },
  choose: { gap: Spacing.one, paddingTop: Spacing.one },
  connectorHeader: { height: BRACKET_HEADER_HEIGHT },
  connector: { pointerEvents: 'none' },
  connectorUpper: { position: 'absolute', top: '25%', left: 0, width: '50%', height: StyleSheet.hairlineWidth },
  connectorLower: { position: 'absolute', top: '75%', left: 0, width: '50%', height: StyleSheet.hairlineWidth },
  connectorStem: { position: 'absolute', top: '25%', bottom: '25%', left: '50%', width: StyleSheet.hairlineWidth },
  connectorForward: { position: 'absolute', top: '50%', left: '50%', right: 0, height: StyleSheet.hairlineWidth },
});
