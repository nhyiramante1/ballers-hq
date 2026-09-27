import type { KnockoutRound } from '@campus-ball/shared/contract';

/** Room for two two-line names plus a note, so wrapped names never push a card past its connector arms. */
export const BRACKET_SLOT_HEIGHT = 160;
export const BRACKET_HEADER_HEIGHT = 26;

export type BracketLayout = {
  columnWidth: number;
  connectorWidth: number;
  contentWidth: number;
};

export type BracketConnectorColors = {
  upper: string;
  lower: string;
  joined: string;
};

/** Three rounds fit inside a 390 px screen's 342 px content column without horizontal scrolling. */
export function bracketLayout(roundCount: number): BracketLayout {
  const columnWidth = roundCount <= 3 ? 94 : 112;
  const connectorWidth = roundCount <= 3 ? 24 : 28;
  return {
    columnWidth,
    connectorWidth,
    contentWidth: Math.max(0, roundCount * columnWidth + Math.max(0, roundCount - 1) * connectorWidth),
  };
}

/** The first round with a playable tie whose winner is not known is the round worth opening on. */
export function currentBracketRoundIndex(rounds: readonly KnockoutRound[]): number {
  const current = rounds.findIndex((round) => round.ties.some((tie) =>
    tie.home !== null && tie.away !== null && tie.winnerSquadId === null));
  return current < 0 ? Math.max(0, rounds.length - 1) : current;
}

/**
 * Align the current round at the left edge when possible. The remaining viewport then contains
 * its connector and successor; clamping at the end keeps the final fully visible.
 */
export function initialBracketOffset(rounds: readonly KnockoutRound[], viewportWidth: number): number {
  const layout = bracketLayout(rounds.length);
  if (layout.contentWidth <= viewportWidth) return 0;
  const stride = layout.columnWidth + layout.connectorWidth;
  const desired = currentBracketRoundIndex(rounds) * stride;
  return Math.max(0, Math.min(desired, layout.contentWidth - viewportWidth));
}

export function bracketOverflow(
  contentWidth: number,
  viewportWidth: number,
  offset: number,
): { left: boolean; right: boolean } {
  const tolerance = 1;
  return {
    left: offset > tolerance,
    right: offset + viewportWidth < contentWidth - tolerance,
  };
}

/** A source arm is highlighted once its tie is decided; the shared path waits for both feeders. */
export function bracketConnectorColors(
  upperDecided: boolean,
  lowerDecided: boolean,
  divider: string,
  primary: string,
): BracketConnectorColors {
  return {
    upper: upperDecided ? primary : divider,
    lower: lowerDecided ? primary : divider,
    joined: upperDecided && lowerDecided ? primary : divider,
  };
}

export function compactRoundName(round: KnockoutRound, index: number, roundCount: number): string {
  const remaining = roundCount - index;
  if (remaining === 1) return 'FINAL';
  if (remaining === 2) return 'SF';
  if (remaining === 3) return 'QF';
  return `R${round.ties.length * 2}`;
}
