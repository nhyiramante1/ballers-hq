import type { MatchDetail, MatchResultOutcome, ReportMatchResultInput, ReviseMatchResultInput } from '@campus-ball/shared';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ActionButton } from '@/components/ui/action-button';
import { useTheme } from '@/hooks/use-theme';
import { Radius, Spacing } from '@/constants/theme';
import {
  matchResultDraftChanged,
  matchResultValue,
  resultDeadlineLabel,
  type MatchResultDraft,
} from '@/view-models/match-result';

type Props = {
  match: MatchDetail;
  disabled: boolean;
  onReport(input: ReportMatchResultInput): void | Promise<unknown>;
  onDispute(input: ReviseMatchResultInput): void;
  onWithdraw(input: ReviseMatchResultInput): void;
};

export function matchResultCopy(match: MatchDetail): string {
  const result = match.result;
  if (!result) return '';
  const awaySquad = match.awaySquad?.name ?? match.opponentName ?? 'Away squad';
  if (result.status === 'unreported') return 'No result has been reported yet.';
  if (result.status === 'closed_unreported') {
    return 'No result was reported before the deadline. This match does not count.';
  }
  if (result.status === 'final') return 'This result is final.';
  const challenge = resultDeadlineLabel(result.challengeClosesAt);
  if (result.status === 'disputed') {
    const disputingSquad = result.disputedBySide === 'home' ? match.squad.name : awaySquad;
    return result.disputeWindowOpen === true
      ? `${disputingSquad} disputed this result. It will not count unless they withdraw by ${challenge}.`
      : `${disputingSquad} disputed this result. This match does not count in either record.`;
  }
  const challengers = (match.organizerId ?? null) !== null ? 'Either squad' : awaySquad;
  return `${challengers} can dispute until ${challenge}. It counts after that.`;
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
  const awayName = match.awaySquad?.name ?? match.opponentName ?? 'Away squad';
  const [kind, setKind] = useState<'outcome' | 'score' | 'forfeit'>(() =>
    result?.forfeitedSide != null ? 'forfeit'
      : result?.outcome != null && result.homeScore === null ? 'outcome' : 'score');
  const [outcome, setOutcome] = useState<MatchResultOutcome>(() => result?.outcome ?? 'draw');
  const [forfeitedSide, setForfeitedSide] = useState<'home' | 'away' | 'both'>(() =>
    result?.forfeitedSide ?? result?.forfeitSuggestedFor?.[0] ?? 'away');
  const [homeScore, setHomeScore] = useState(() => result?.homeScore ?? 0);
  const [awayScore, setAwayScore] = useState(() => result?.awayScore ?? 0);
  const initiallyReported = result?.outcome != null || result?.forfeitedSide != null;
  const [editing, setEditing] = useState(() => !initiallyReported);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!result) return;
    setKind(result.forfeitedSide != null ? 'forfeit'
      : result.outcome != null && result.homeScore === null ? 'outcome' : 'score');
    setOutcome(result.outcome ?? 'draw');
    setForfeitedSide(result.forfeitedSide ?? result.forfeitSuggestedFor?.[0] ?? 'away');
    setHomeScore(result.homeScore ?? 0);
    setAwayScore(result.awayScore ?? 0);
    setEditing(result.outcome === null && result.forfeitedSide == null);
  }, [result?.revision]);

  useEffect(() => {
    if (!savedNotice) return;
    const timer = setTimeout(() => setSavedNotice(false), 2400);
    return () => clearTimeout(timer);
  }, [savedNotice]);

  if (!result) return null;
  const canWrite = match.viewer.canReportResult === true || match.viewer.canCorrectResult === true;
  const reported = result.outcome != null || result.forfeitedSide != null;
  const draft = { kind, outcome, forfeitedSide, homeScore, awayScore } satisfies MatchResultDraft;
  const hasUnsavedChanges = matchResultDraftChanged(result, draft);
  const submit = async () => {
    let saved: unknown;
    if (kind === 'score') {
      saved = await onReport({ kind, expectedRevision: result.revision, homeScore, awayScore });
    } else if (kind === 'forfeit') {
      saved = await onReport({ kind, expectedRevision: result.revision, forfeitedSide });
    } else {
      saved = await onReport({ kind, expectedRevision: result.revision, outcome });
    }
    // useMatch returns null when the write fails. Void remains a successful component seam.
    if (saved === null) return;
    setEditing(false);
    setSavedNotice(true);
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
      {editing && canWrite && kind === 'score' && (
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
      {editing && canWrite && kind === 'outcome' && (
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
      {editing && canWrite && kind === 'forfeit' && (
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
      {reported && !editing && (
        <View style={styles.summaryRow}>
          <ThemedText type="smallBold" style={styles.summaryScore}>{matchResultValue(match)}</ThemedText>
          <View style={[styles.savedChip, { borderColor: theme.border, backgroundColor: theme.backgroundSelected }]}>
            <ThemedText type="caption" themeColor={result.status === 'disputed' ? 'warning' : 'textSecondary'}>
              {result.status === 'final' ? 'Final' : result.status === 'disputed' ? 'Disputed' : 'Pending'}
            </ThemedText>
          </View>
          {match.viewer.canCorrectResult === true && (
            <Pressable accessibilityRole="button" accessibilityLabel="Edit result" disabled={disabled} onPress={() => {
              setSavedNotice(false);
              setEditing(true);
            }} style={styles.editLink}>
              <ThemedText type="small" themeColor="primary">Edit result</ThemedText>
            </Pressable>
          )}
        </View>
      )}
      {(!reported || editing || result.status === 'disputed') && <ThemedText type="small" themeColor={result.status === 'disputed' ? 'warning' : 'textSecondary'}>
        {canWrite && !reported
          ? match.awaySquad == null
            ? `Report the score against ${awayName}. It shows on the match card; matches against squads not on the app do not count toward squad records.`
            : 'Report the result for both squads. The other squad can dispute it for 24 hours.'
          : matchResultCopy(match)}
      </ThemedText>}
      {savedNotice && !editing && <ThemedText type="smallBold" themeColor="primary">Saved</ThemedText>}
      {canWrite && editing && (
        <View style={styles.footer}>
          {hasUnsavedChanges && <ActionButton
            label={reported ? 'Save corrected result' : 'Report result'}
            disabled={disabled}
            onPress={() => { void submit(); }}
          />}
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
          {reported && <Pressable accessibilityRole="button" disabled={disabled} onPress={() => {
            setKind(result.forfeitedSide != null ? 'forfeit'
              : result.outcome != null && result.homeScore === null ? 'outcome' : 'score');
            setOutcome(result.outcome ?? 'draw');
            setForfeitedSide(result.forfeitedSide ?? result.forfeitSuggestedFor?.[0] ?? 'away');
            setHomeScore(result.homeScore ?? 0);
            setAwayScore(result.awayScore ?? 0);
            setEditing(false);
          }} style={styles.switchLink}>
            <ThemedText type="small" themeColor="textSecondary">Cancel edit</ThemedText>
          </Pressable>}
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
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  summaryScore: { flex: 1 },
  savedChip: { borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: Spacing.compact, paddingVertical: Spacing.half },
  editLink: { paddingVertical: Spacing.one },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  rowName: { flex: 1 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  scoreValue: { minWidth: 28, textAlign: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
});
