import type { MatchDetail, MatchResultOutcome, ReportMatchResultInput, ReviseMatchResultInput } from '@campus-ball/shared';
import { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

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
  if (!result?.outcome) return 'No result';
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
    return result.disputeWindowOpen === true
      ? `${awaySquad} disputed this result. It will not count unless they withdraw by ${challenge}.`
      : `${awaySquad} disputed this result. This match does not count in either record.`;
  }
  return `${resultValue(match)}. ${awaySquad} can dispute until ${challenge}. This does not count yet.`;
}

function parsedScore(value: string): number | null {
  if (!/^\d{1,2}$/.test(value)) return null;
  const score = Number(value);
  return score >= 0 && score <= 99 ? score : null;
}

export function MatchResultPanel({ match, disabled, onReport, onDispute, onWithdraw }: Props) {
  const theme = useTheme();
  const result = match.result;
  const [kind, setKind] = useState<'outcome' | 'score'>(() =>
    result?.homeScore !== null && result?.homeScore !== undefined ? 'score' : 'outcome');
  const [outcome, setOutcome] = useState<MatchResultOutcome>(() => result?.outcome ?? 'draw');
  const [homeScore, setHomeScore] = useState(() => result?.homeScore?.toString() ?? '');
  const [awayScore, setAwayScore] = useState(() => result?.awayScore?.toString() ?? '');

  useEffect(() => {
    if (!result) return;
    setKind(result.homeScore !== null ? 'score' : 'outcome');
    setOutcome(result.outcome ?? 'draw');
    setHomeScore(result.homeScore?.toString() ?? '');
    setAwayScore(result.awayScore?.toString() ?? '');
  }, [result?.revision]);

  if (!result) return null;
  const canWrite = match.viewer.canReportResult === true || match.viewer.canCorrectResult === true;
  const parsedHome = parsedScore(homeScore);
  const parsedAway = parsedScore(awayScore);
  const scoreInvalid = kind === 'score' && (parsedHome === null || parsedAway === null);
  const submit = () => {
    if (kind === 'score') {
      if (parsedHome === null || parsedAway === null) return;
      onReport({ kind, expectedRevision: result.revision, homeScore: parsedHome, awayScore: parsedAway });
      return;
    }
    onReport({ kind, expectedRevision: result.revision, outcome });
  };

  return (
    <View style={styles.stack}>
      <ThemedText type="label">{resultValue(match)}</ThemedText>
      <ThemedText themeColor={result.status === 'disputed' ? 'warning' : 'textSecondary'}>
        {matchResultCopy(match)}
      </ThemedText>
      {canWrite && (
        <View style={[styles.editor, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
          <View style={styles.actions}>
            <ActionButton label="Outcome only" tone={kind === 'outcome' ? 'primary' : 'secondary'}
              disabled={disabled} onPress={() => setKind('outcome')} />
            <ActionButton label="Exact score" tone={kind === 'score' ? 'primary' : 'secondary'}
              disabled={disabled} onPress={() => setKind('score')} />
          </View>
          {kind === 'outcome' ? (
            <View style={styles.actions}>
              {([
                ['home_win', 'Home won'], ['draw', 'Draw'], ['away_win', 'Away won'],
              ] as const).map(([value, label]) => (
                <ActionButton key={value} label={label} tone={outcome === value ? 'primary' : 'secondary'}
                  disabled={disabled} onPress={() => setOutcome(value)} />
              ))}
            </View>
          ) : (
            <View style={styles.scores}>
              <TextInput accessibilityLabel={`${match.squad.name} score`} value={homeScore}
                onChangeText={setHomeScore} keyboardType="number-pad" maxLength={2}
                placeholder="0" placeholderTextColor={theme.textSecondary}
                style={[styles.score, { borderColor: theme.border, color: theme.text }]} />
              <ThemedText>–</ThemedText>
              <TextInput accessibilityLabel={`${match.awaySquad?.name ?? 'Away'} score`} value={awayScore}
                onChangeText={setAwayScore} keyboardType="number-pad" maxLength={2}
                placeholder="0" placeholderTextColor={theme.textSecondary}
                style={[styles.score, { borderColor: theme.border, color: theme.text }]} />
            </View>
          )}
          <ActionButton
            label={match.viewer.canCorrectResult === true ? 'Save corrected result' : 'Report result'}
            disabled={disabled || scoreInvalid}
            onPress={submit}
          />
        </View>
      )}
      {match.viewer.canDisputeResult === true && (
        <ActionButton label="Dispute this result" tone="warning" disabled={disabled}
          onPress={() => onDispute({ expectedRevision: result.revision })} />
      )}
      {match.viewer.canWithdrawResultDispute === true && (
        <ActionButton label="Withdraw result dispute" tone="secondary" disabled={disabled}
          onPress={() => onWithdraw({ expectedRevision: result.revision })} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: Spacing.two },
  editor: { borderWidth: 1, borderRadius: Radius.md, gap: Spacing.two, padding: Spacing.compact },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  scores: { alignItems: 'center', flexDirection: 'row', gap: Spacing.two },
  score: { borderWidth: 1, borderRadius: Radius.sm, minWidth: 72, padding: Spacing.two, textAlign: 'center' },
});
