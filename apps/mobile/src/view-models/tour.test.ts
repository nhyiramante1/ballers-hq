import { matchPlayerSchema, playerSummarySchema, squadSchema } from '@campus-ball/shared/contract';
import { describe, expect, it } from 'vitest';

import {
  CURRENT_TOUR_VERSION,
  isFirstTourCard,
  isLastTourCard,
  isValidTourIndex,
  needsTour,
  tourAppliesTo,
  nextTourIndex,
  previousTourIndex,
  primaryControlLabel,
  TOUR_CARDS,
  TOUR_LINEUP,
  TOUR_PLAYER,
  TOUR_SQUADS,
  tourStepNumber,
} from './tour';

describe('needsTour', () => {
  it('shows the tour when nothing has been seen', () => {
    expect(needsTour(null)).toBe(true);
  });

  it('stays hidden once the current version has been seen', () => {
    expect(needsTour(CURRENT_TOUR_VERSION)).toBe(false);
  });

  /**
   * **The dispatch's own acceptance test, run against the real constant.** A person who saw
   * an earlier tour must be shown a later one — this is what makes adding a fifth card someday
   * actually reach people who already dismissed the first four, rather than reaching only
   * brand-new accounts.
   */
  it('re-shows when the current version is ahead of what this device saw', () => {
    expect(needsTour(CURRENT_TOUR_VERSION - 1)).toBe(true);
  });

  it('never re-shows for a version ahead of current — nothing to catch up on', () => {
    expect(needsTour(CURRENT_TOUR_VERSION + 1)).toBe(false);
  });
});

/**
 * #11. The cards are a player's cards; an organiser who has just said "I'll organise" must not be
 * walked through "Call a match" and "Your squad" on a tab bar that has no Squad in it.
 */
describe('tourAppliesTo', () => {
  it('shows the walkthrough in playing mode', () => {
    expect(tourAppliesTo('playing')).toBe(true);
  });

  it('withholds it in organising mode', () => {
    expect(tourAppliesTo('organizing')).toBe(false);
  });

  it('treats a server that sends no mode as playing — the only mode it knows', () => {
    expect(tourAppliesTo(undefined)).toBe(true);
    expect(tourAppliesTo(null)).toBe(true);
  });
});

describe('TOUR_CARDS', () => {
  it('stays within CV-107\'s five-or-six-card range', () => {
    expect(TOUR_CARDS.length).toBeGreaterThanOrEqual(5);
    expect(TOUR_CARDS.length).toBeLessThanOrEqual(6);
  });

  it('gives every card one real-component preview', () => {
    const previews = TOUR_CARDS.map((card) => card.preview);
    expect(new Set(previews).size).toBe(previews.length);
  });

  it('has a unique id per card, since the screen will key React lists on it', () => {
    const ids = TOUR_CARDS.map((card) => card.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('keeps every real-component preview subject on the production contract', () => {
    expect(playerSummarySchema.safeParse(TOUR_PLAYER).success).toBe(true);
    expect(squadSchema.array().safeParse(TOUR_SQUADS).success).toBe(true);
    expect(matchPlayerSchema.array().safeParse(TOUR_LINEUP).success).toBe(true);
  });
});

describe('tourStepNumber', () => {
  it('is 1-indexed for reader-facing copy', () => {
    expect(tourStepNumber(0)).toBe(1);
    expect(tourStepNumber(TOUR_CARDS.length - 1)).toBe(TOUR_CARDS.length);
  });
});

describe('isValidTourIndex / isFirstTourCard / isLastTourCard', () => {
  it('accepts every real position and rejects both sides of the range', () => {
    for (let i = 0; i < TOUR_CARDS.length; i += 1) expect(isValidTourIndex(i)).toBe(true);
    expect(isValidTourIndex(-1)).toBe(false);
    expect(isValidTourIndex(TOUR_CARDS.length)).toBe(false);
  });

  it('names exactly one first and one last card', () => {
    expect(isFirstTourCard(0)).toBe(true);
    expect(isFirstTourCard(1)).toBe(false);
    expect(isLastTourCard(TOUR_CARDS.length - 1)).toBe(true);
    expect(isLastTourCard(TOUR_CARDS.length - 2)).toBe(false);
  });
});

describe('nextTourIndex / previousTourIndex — clamped, not wrapped', () => {
  /**
   * **A carousel that loops from the last card back to the first reads as broken, not as a
   * feature.** This is the property that rules that out: advancing from the last index must
   * stay put, and retreating from the first index must stay put. A wrap would send someone who
   * just finished reading the last card straight back to card 1 with no visual cue that anything
   * different happened.
   */
  it('refuses to advance past the last card', () => {
    const last = TOUR_CARDS.length - 1;
    expect(nextTourIndex(last)).toBe(last);
  });

  it('refuses to retreat before the first card', () => {
    expect(previousTourIndex(0)).toBe(0);
  });

  it('moves by exactly one in the middle of the deck', () => {
    expect(nextTourIndex(1)).toBe(2);
    expect(previousTourIndex(2)).toBe(1);
  });
});

describe('primaryControlLabel', () => {
  it('reads "Next" everywhere except the last card', () => {
    for (let i = 0; i < TOUR_CARDS.length - 1; i += 1) {
      expect(primaryControlLabel(i)).toBe('Next');
    }
  });

  /**
   * A button still reading "Next" on the last card describes an action ("go forward") that
   * there actually means "finish" — the same copy-versus-behaviour mismatch CV-95 and CN-B1
   * both found and fixed elsewhere on this codebase.
   */
  it('reads "Done" on the last card, not "Next"', () => {
    expect(primaryControlLabel(TOUR_CARDS.length - 1)).toBe('Done');
  });
});
