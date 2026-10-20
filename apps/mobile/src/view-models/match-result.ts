import type { MatchResult, MatchResultOutcome } from '@campus-ball/shared';

type ResultMatch = {
  squad: { name: string };
  awaySquad?: { name: string } | null;
  opponentName?: string | null;
  result?: MatchResult | null;
  resultTeamColours?: { a: string; b: string } | null;
  lineup?: { teamColours?: { a: string; b: string } } | null;
};

const kitName = (colour: string) => colour.charAt(0).toUpperCase() + colour.slice(1);

/**
 * Who the two sides are. A squad-only game (no away squad, no named opponent) is Team A v Team B
 * inside one squad, named by its kits: "Black" and "White" (owner, 2026-10-18).
 */
export function resultSideNames(match: ResultMatch, awayFallback = 'Away squad'): { home: string; away: string } {
  const colours = match.resultTeamColours ?? match.lineup?.teamColours;
  if (!match.awaySquad && !match.opponentName) {
    return colours ? { home: kitName(colours.a), away: kitName(colours.b) } : { home: 'Team A', away: 'Team B' };
  }
  return { home: match.squad.name, away: match.awaySquad?.name ?? match.opponentName ?? awayFallback };
}

/** The result as a scoreline first, falling back to the server's outcome-only forms. */
export function matchResultValue(match: ResultMatch): string {
  const result = match.result;
  if (!result) return 'No result';
  if (result.forfeitedSide === 'both') return 'Both squads forfeited';
  const sides = resultSideNames(match);
  if (result.forfeitedSide === 'home') return `${sides.away} won by walkover`;
  if (result.forfeitedSide === 'away') return `${sides.home} won by walkover`;
  if (!result.outcome) return 'No result';
  if (result.homeScore !== null && result.awayScore !== null) {
    return `${sides.home} ${result.homeScore}-${result.awayScore} ${resultSideNames(match, 'Away').away}`;
  }
  if (result.outcome === 'draw') return 'Draw';
  return result.outcome === 'home_win' ? `${sides.home} won` : `${sides.away} won`;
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
