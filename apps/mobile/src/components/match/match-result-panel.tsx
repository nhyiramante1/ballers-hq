import type { MatchDetail, MatchResultOutcome, ReportMatchResultInput, ReviseMatchResultInput } from '@campus-ball/shared';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { useTheme } from '@/hooks/use-theme';
import { Radius, Spacing } from '@/constants/theme';

type Props = {
  match: MatchDetail;
  disabled: boolean;
  onReport(input: ReportMatchResultInput): void;
  onDispute(input: ReviseMatchResultInput): void;
  onWithdraw(input: ReviseMatchResultInput): void;
};

function resultValue(match: MatchDetail): string {
  const result = match.result;
  if (!result) return 'No result';
  if (result.forfeitedSide === 'both') return 'Both squads forfeited';
  if (result.forfeitedSide === 'home') return `${match.awaySquad?.name ?? 'Away squad'} won by walkover`;
  if (result.forfeitedSide === 'away') return `${match.squad.name} won by walkover`;
  if (!result.outcome) return 'No result';
  if (result.homeScore !== null && result.awayScore !== null) {
    return `${match.squad.name} ${result.homeScore}–${result.awayScore} ${match.awaySquad?.name ?? 'Away'}`;
  }
  if (result.outcome === 'draw') return 'Draw';
  return result.outcome === 'home_win'
    ? `${match.squad.name} won`
    : `${match.awaySquad?.name ?? 'Away squad'} won`;
}

export function matchResultCopy(match: MatchDetail): string {
  const result = match.result;
  if (!result) return '';
  const awaySquad = match.awaySquad?.name ?? 'Away squad';
  if (result.status === 'unreported') return 'No result has been reported yet.';
  if (result.status === 'closed_unreported') {
    return 'No result was reported before the deadline. This match does not count.';
  }
  if (result.status === 'final') return `${resultValue(match)}. This result is final.`;
  const challenge = result.challengeClosesAt
    ? new Date(result.challengeClosesAt).toLocaleString()
    : '';
  if (result.status === 'disputed') {
    const disputingSquad = result.disputedBySide === 'home' ? match.squad.name : awaySquad;
    return result.disputeWindowOpen === true
      ? `${disputingSquad} disputed this result. It will not count unless they withdraw by ${challenge}.`
      : `${disputingSquad} disputed this result. This match does not count in either record.`;
  }
  const challengers = match.organizerId !== null ? 'Either squad' : awaySquad;
  return `${resultValue(match)}. ${challengers} can dispute until ${challenge}. This does not count yet.`;
}

/**
 * **A scoreboard, not a form — owner, 2026-09-15: "the match result tab is a bit confusing".**
 *
 * It said "No result" twice, then stacked a mode switch, three long outcome buttons and a submit
 * button in one box. Reporting now reads like the thing being reported: each squad on its own row
 * with its score, a one-line reading of what that score means, and one button. Knowing only who won
 * is the exception, so it is a quiet link to a compact picker rather than an equal first choice.
 * Once reported, the same rows show the score read-only with the state beneath.
 */
export function MatchResultPanel({ match, disabled, onReport, onDispute, onWithdraw }: Props) {
  const theme = useTheme();
  const result = match.result;
  const homeName = match.squad.name;
  const awayName = match.awaySquad?.name ?? 'Away squad';
  const [kind, setKind] = useState<'outcome' | 'score' | 'forfeit'>(() =>
    result?.forfeitedSide != null ? 'forfeit'
      : result?.outcome != null && result.homeScore === null ? 'outcome' : 'score');
  const [outcome, setOutcome] = useState<MatchResultOutcome>(() => result?.outcome ?? 'draw');
  const [forfeitedSide, setForfeitedSide] = useState<'home' | 'away' | 'both'>(() =>
    result?.forfeitedSide ?? result?.forfeitSuggestedFor?.[0] ?? 'away');
  const [homeScore, setHomeScore] = useState(() => result?.homeScore ?? 0);
  const [awayScore, setAwayScore] = useState(() => result?.awayScore ?? 0);

  useEffect(() => {
    if (!result) return;
    setKind(result.forfeitedSide != null ? 'forfeit'
      : result.outcome != null && result.homeScore === null ? 'outcome' : 'score');
    setOutcome(result.outcome ?? 'draw');
    setForfeitedSide(result.forfeitedSide ?? result.forfeitSuggestedFor?.[0] ?? 'away');
    setHomeScore(result.homeScore ?? 0);
    setAwayScore(result.awayScore ?? 0);
  }, [result?.revision]);

  if (!result) return null;
  const canWrite = match.viewer.canReportResult === true || match.viewer.canCorrectResult === true;
  const reported = result.outcome != null || result.forfeitedSide != null;
  const submit = () => {
    if (kind === 'score') {
      onReport({ kind, expectedRevision: result.revision, homeScore, awayScore });
      return;
    }
    if (kind === 'forfeit') {
      onReport({ kind, expectedRevision: result.revision, forfeitedSide });
      return;
    }
    onReport({ kind, expectedRevision: result.revision, outcome });
  };
  const scoreReading = homeScore === awayScore
    ? `Draw, ${homeScore}–${awayScore}`
    : `${homeScore > awayScore ? homeName : awayName} win ${Math.max(homeScore, awayScore)}–${Math.min(homeScore, awayScore)}`;
  const sideChoiceNeeded = match.viewer.sideSelectionNeeded === true &&
    match.viewer.viewerSquadId == null && match.awaySquad != null;
  const withdrawalSquadId = match.viewer.viewerSquadId ??
    (result.disputedBySide === 'home' ? match.squad.id
      : result.disputedBySide === 'away' ? match.awaySquad?.id ?? null : null);

  const row = (name: string, score: number | null, setScore?: (value: number) => void) => (
    <View style={styles.row}>
      <ThemedText type="smallBold" numberOfLines={1} style={styles.rowName}>{name}</ThemedText>
      {setScore ? (
        <View style={styles.stepper}>
          <ActionButton label="−" tone="secondary" disabled={disabled || (score ?? 0) <= 0}
            onPress={() => setScore(Math.max(0, (score ?? 0) - 1))} />
          <ThemedText type="section" style={styles.scoreValue} accessibilityLabel={`${name} score ${score ?? 0}`}>
            {score ?? 0}
          </ThemedText>
          <ActionButton label="+" tone="secondary" disabled={disabled || (score ?? 0) >= 99}
            onPress={() => setScore(Math.min(99, (score ?? 0) + 1))} />
        </View>
      ) : (
        <ThemedText type="section" style={styles.scoreValue}>{score === null ? '–' : score}</ThemedText>
      )}
    </View>
  );

  return (
    <View style={styles.stack}>
      {canWrite && kind === 'score' && (
        <View style={[styles.board, { borderColor: theme.border }]}>
          {row(homeName, homeScore, setHomeScore)}
          {row(awayName, awayScore, setAwayScore)}
          <ThemedText type="small" themeColor="textSecondary">{scoreReading}</ThemedText>
        </View>
      )}
      {/* Owner, 2026-09-15: "a little more symmetric". Three equal rows, the squads either side of Draw. */}
      {/*
        **One solid green on the panel — owner, 2026-09-15:** "three green buttons and you can't very well
        tell what's going on". The chosen outcome is a green-outlined, green-tinted box; Report result is
        the only filled button, so the choice and the action never look alike.
      */}
      {canWrite && kind === 'outcome' && (
        <View style={[styles.board, { borderColor: theme.border }]}>
          <ThemedText type="smallBold">Who won?</ThemedText>
          <View accessibilityRole="radiogroup" style={styles.choices}>
            {([
              ['home_win', `${homeName} won`], ['draw', 'Draw'], ['away_win', `${awayName} won`],
            ] as const).map(([value, label]) => {
              const selected = outcome === value;
              return (
                <Pressable
                  key={value}
                  accessibilityRole="radio"
                  accessibilityLabel={label}
                  accessibilityState={{ checked: selected, disabled }}
                  disabled={disabled}
                  onPress={() => setOutcome(value)}
                  style={[styles.choice, {
                    borderColor: selected ? theme.primary : theme.border,
                    backgroundColor: selected ? theme.backgroundSelected : 'transparent',
                  }]}>
                  <ThemedText type="smallBold" style={{ color: selected ? theme.primary : theme.text }}>{label}</ThemedText>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
      {canWrite && kind === 'forfeit' && (
        <View style={[styles.board, { borderColor: theme.border }]}>
          <ThemedText type="smallBold">Who could not field a team?</ThemedText>
          <View accessibilityRole="radiogroup" style={styles.choices}>
            {([
              ['home', homeName], ['away', awayName], ['both', 'Both squads'],
            ] as const).map(([value, label]) => {
              const selected = forfeitedSide === value;
              return (
                <Pressable key={value} accessibilityRole="radio" accessibilityLabel={`${label} forfeited`}
                  accessibilityState={{ checked: selected, disabled }} disabled={disabled}
                  onPress={() => setForfeitedSide(value)} style={[styles.choice, {
                    borderColor: selected ? theme.primary : theme.border,
                    backgroundColor: selected ? theme.backgroundSelected : 'transparent',
                  }]}>
                  <ThemedText type="smallBold" style={{ color: selected ? theme.primary : theme.text }}>
                    {label}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
      {!canWrite && reported && result.homeScore !== null && (
        <View style={[styles.board, { borderColor: theme.border }]}>
          {row(homeName, result.homeScore)}
          {row(awayName, result.awayScore)}
        </View>
      )}
      {!canWrite && reported && result.homeScore === null && (
        <ThemedText type="label">{resultValue(match)}</ThemedText>
      )}
      <ThemedText type="small" themeColor={result.status === 'disputed' ? 'warning' : 'textSecondary'}>
        {canWrite && !reported ? 'Report the result for both squads. The other squad can dispute it for 72 hours.' : matchResultCopy(match)}
      </ThemedText>
      {canWrite && (
        <View style={styles.footer}>
          <ActionButton
            label={match.viewer.canCorrectResult === true ? 'Save corrected result' : 'Report result'}
            disabled={disabled}
            onPress={submit}
          />
          {kind !== 'forfeit' && <Pressable
            accessibilityRole="button"
            disabled={disabled}
            onPress={() => setKind(kind === 'score' ? 'outcome' : 'score')}
            style={styles.switchLink}>
            <ThemedText type="small" themeColor="primary">
              {kind === 'score' ? 'Only know who won?' : 'Enter the score instead'}
            </ThemedText>
          </Pressable>}
          {(
            <Pressable accessibilityRole="button" disabled={disabled}
              onPress={() => setKind(kind === 'forfeit' ? 'score' : 'forfeit')} style={styles.switchLink}>
              <ThemedText type="small" themeColor="primary">
                {kind === 'forfeit' ? 'Enter the score instead'
                  : (result.forfeitSuggestedFor?.length ?? 0) > 0
                    ? 'Report the suggested walkover'
                    : 'Report a walkover instead'}
              </ThemedText>
            </Pressable>
          )}
        </View>
      )}
      {match.viewer.canDisputeResult === true && sideChoiceNeeded && match.awaySquad && (
        <View style={styles.footer}>
          <ThemedText type="small" themeColor="textSecondary">Which squad are you disputing for?</ThemedText>
          <View style={styles.actions}>
            <ActionButton label={`Dispute for ${homeName}`} tone="warning" disabled={disabled}
              onPress={() => onDispute({ expectedRevision: result.revision, actingSquadId: match.squad.id })} />
            <ActionButton label={`Dispute for ${awayName}`} tone="warning" disabled={disabled}
              onPress={() => onDispute({ expectedRevision: result.revision, actingSquadId: match.awaySquad!.id })} />
          </View>
        </View>
      )}
      {match.viewer.canDisputeResult === true && !sideChoiceNeeded && (
        <ActionButton label="Dispute this result" tone="warning" disabled={disabled}
          onPress={() => onDispute({ expectedRevision: result.revision,
            ...(match.viewer.viewerSquadId ? { actingSquadId: match.viewer.viewerSquadId } : {}) })} />
      )}
      {match.viewer.canWithdrawResultDispute === true && (
        <ActionButton label="Withdraw result dispute" tone="secondary" disabled={disabled}
          onPress={() => onWithdraw({ expectedRevision: result.revision,
            ...(withdrawalSquadId ? { actingSquadId: withdrawalSquadId } : {}) })} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: Spacing.three },
  choices: { gap: Spacing.two },
  choice: { borderWidth: 1.5, borderRadius: Radius.md, paddingVertical: Spacing.compact, paddingHorizontal: Spacing.three, alignItems: 'center' },
  footer: { gap: Spacing.one, marginTop: Spacing.one },
  switchLink: { alignSelf: 'center', paddingVertical: Spacing.two },
  board: { borderWidth: 1, borderRadius: Radius.md, gap: Spacing.two, padding: Spacing.compact },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  rowName: { flex: 1 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  scoreValue: { minWidth: 28, textAlign: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
});
