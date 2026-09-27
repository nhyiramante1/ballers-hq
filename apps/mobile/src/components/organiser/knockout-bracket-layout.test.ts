import type { KnockoutRound } from '@campus-ball/shared/contract';
import { describe, expect, it } from 'vitest';

import {
  bracketConnectorColors,
  bracketLayout,
  bracketOverflow,
  compactRoundName,
  currentBracketRoundIndex,
  initialBracketOffset,
} from './knockout-bracket-layout';

function rounds(count: number, current: number): KnockoutRound[] {
  return Array.from({ length: count }, (_, index) => ({
    round: index + 1,
    name: index === count - 1 ? 'Final' : `Round ${index + 1}`,
    ties: Array.from({ length: 2 ** (count - index - 1) }, (_, tieIndex) => ({
      home: { squadId: `00000000-0000-4000-8000-${String(index * 10 + tieIndex + 1).padStart(12, '0')}`, squadName: 'Home', seed: tieIndex + 1 },
      away: { squadId: `10000000-0000-4000-8000-${String(index * 10 + tieIndex + 1).padStart(12, '0')}`, squadName: 'Away', seed: 2 ** count - tieIndex },
      matchId: null,
      winnerSquadId: index < current ? `00000000-0000-4000-8000-${String(index * 10 + tieIndex + 1).padStart(12, '0')}` : null,
    })),
  }));
}

describe('knockout bracket layout', () => {
  it('fits an eight-squad QF, SF and final inside a 390 px screen content column', () => {
    expect(bracketLayout(3).contentWidth).toBe(330);
    expect(bracketLayout(3).contentWidth).toBeLessThanOrEqual(342);
    const bracket = rounds(3, 1);
    expect(bracket.map((round, index) => compactRoundName(round, index, bracket.length)))
      .toEqual(['QF', 'SF', 'FINAL']);
  });

  it('keeps four rounds scrollable and opens on the current round beside its successor', () => {
    const bracket = rounds(4, 1);
    const layout = bracketLayout(bracket.length);
    const viewport = 342;
    const offset = initialBracketOffset(bracket, viewport);

    expect(layout.contentWidth).toBe(532);
    expect(currentBracketRoundIndex(bracket)).toBe(1);
    expect(offset).toBe(140);
    expect(offset + viewport).toBeGreaterThanOrEqual(2 * (layout.columnWidth + layout.connectorWidth) + layout.columnWidth);
  });

  it('shows a swipe hint only for content outside the visible window', () => {
    expect(bracketOverflow(330, 342, 0)).toEqual({ left: false, right: false });
    expect(bracketOverflow(532, 342, 140)).toEqual({ left: true, right: true });
    expect(bracketOverflow(532, 342, 190)).toEqual({ left: true, right: false });
  });

  it('highlights decided source paths without claiming an undecided joined path', () => {
    expect(bracketConnectorColors(false, false, 'divider', 'primary'))
      .toEqual({ upper: 'divider', lower: 'divider', joined: 'divider' });
    expect(bracketConnectorColors(true, false, 'divider', 'primary'))
      .toEqual({ upper: 'primary', lower: 'divider', joined: 'divider' });
    expect(bracketConnectorColors(true, true, 'divider', 'primary'))
      .toEqual({ upper: 'primary', lower: 'primary', joined: 'primary' });
  });
});
