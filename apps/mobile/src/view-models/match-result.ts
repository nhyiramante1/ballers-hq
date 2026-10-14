import type { MatchResult, MatchResultOutcome } from '@campus-ball/shared';

type ResultMatch = {
  squad: { name: string };
  awaySquad?: { name: string } | null;
  opponentName?: string | null;
  result?: MatchResult | null;
};

/** The result as a scoreline first, falling back to the server's outcome-only forms. */
export function matchResultValue(match: ResultMatch): string {
  const result = match.result;
  if (!result) return 'No result';
  if (result.forfeitedSide === 'both') return 'Both squads forfeited';
  if (result.forfeitedSide === 'home') return `${(match.awaySquad?.name ?? match.opponentName ?? 'Away squad')} won by walkover`;
  if (result.forfeitedSide === 'away') return `${match.squad.name} won by walkover`;
  if (!result.outcome) return 'No result';
  if (result.homeScore !== null && result.awayScore !== null) {
    return `${match.squad.name} ${result.homeScore}-${result.awayScore} ${(match.awaySquad?.name ?? match.opponentName ?? 'Away')}`;
  }
  if (result.outcome === 'draw') return 'Draw';
  return result.outcome === 'home_win'
    ? `${match.squad.name} won`
    : `${(match.awaySquad?.name ?? match.opponentName ?? 'Away squad')} won`;
}

/** A short device-local deadline: weekday and time, deliberately without seconds. */
export function resultDeadlineLabel(value: string | null): string {
  if (value === null) return '';
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}

/** Match rows expose only a settled fact, never a pending or disputed claim. */
export function finalMatchResultValue(match: ResultMatch): string | null {
  return match.result?.status === 'final' ? matchResultValue(match) : null;
}

export type MatchResultDraft = {
  kind: 'outcome' | 'score' | 'forfeit';
  outcome: MatchResultOutcome;
  forfeitedSide: 'home' | 'away' | 'both';
  homeScore: number;
  awayScore: number;
};

/** A saved result has no primary action until the editor actually diverges from it. */
export function matchResultDraftChanged(result: MatchResult, draft: MatchResultDraft): boolean {
  if (result.outcome === null && result.forfeitedSide == null) return true;
  const savedKind = result.forfeitedSide != null ? 'forfeit'
    : result.homeScore === null ? 'outcome' : 'score';
  if (draft.kind !== savedKind) return true;
  if (draft.kind === 'score') return draft.homeScore !== result.homeScore || draft.awayScore !== result.awayScore;
  if (draft.kind === 'forfeit') return draft.forfeitedSide !== result.forfeitedSide;
  return draft.outcome !== result.outcome;
}
