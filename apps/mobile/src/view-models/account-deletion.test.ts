import { describe, expect, it } from 'vitest';
import type { DeleteAccountOutcome } from '@campus-ball/shared/contract';

import {
  DELETION_CONSEQUENCES,
  canDelete,
  deletionOutcomeLines,
} from './account-deletion';

describe('DELETION_CONSEQUENCES', () => {
  /**
   * **The assertion is coverage of the decisions, not of the wording.** Each of §5b's four
   * recorded consequences must be represented, because a screen that drops one takes consent to
   * something the person was never told. Matching on a distinctive substring rather than the
   * whole sentence lets the copy be edited without the test becoming a spelling check — but
   * deleting a consequence outright fails.
   */
  it('names every consequence the owner decided must be named', () => {
    const all = DELETION_CONSEQUENCES.map((c) => `${c.heading} ${c.detail}`).join(' ').toLowerCase();

    expect(all).toContain('signed out');           // identity severed
    expect(all).toContain('former player');        // the tombstone
    expect(all).toContain('cancelled');            // hosted matches
    expect(all).toContain('told');                 // people are notified
    expect(all).toContain('no grace period');      // immediate
    expect(all).toContain('new person');           // the re-signup reset
  });

  it('leads with what happens to you, not with the mechanism', () => {
    expect(DELETION_CONSEQUENCES[0]?.heading).toContain('name');
  });
});

describe('deletionOutcomeLines', () => {
  const outcome = (over: Partial<DeleteAccountOutcome>): DeleteAccountOutcome =>
    ({ transferred: [], cancelled: [], ...over });

  it('says who now hosts a transferred match', () => {
    const lines = deletionOutcomeLines(outcome({
      transferred: [{ matchId: 'm1', slug: 'a', venueName: 'Phi Chi Field', newHostName: 'Kwame' }],
    }));

    expect(lines).toEqual(['Phi Chi Field is now hosted by Kwame.']);
  });

  it('says a cancelled match was cancelled and that people were told', () => {
    const lines = deletionOutcomeLines(outcome({
      cancelled: [{ matchId: 'm2', slug: 'b', venueName: 'The Knollcrest', reason: 'host_deleted' }],
    }));

    expect(lines[0]).toContain('The Knollcrest was cancelled');
    expect(lines[0]).toContain('told');
  });

  /**
   * Nothing moved is a real answer rather than a missing one, and the screen renders it as such.
   * Asserted so a later "tidy-up" that returns a placeholder line has to argue with a test.
   */
  it('returns nothing when the deletion touched nobody else', () => {
    expect(deletionOutcomeLines(outcome({}))).toEqual([]);
  });

  it('lists transfers before cancellations, so the recoverable news comes first', () => {
    const lines = deletionOutcomeLines(outcome({
      transferred: [{ matchId: 'm1', slug: 'a', venueName: 'Field', newHostName: 'Ama' }],
      cancelled: [{ matchId: 'm2', slug: 'b', venueName: 'Court', reason: 'host_deleted' }],
    }));

    expect(lines[0]).toContain('now hosted by');
    expect(lines[1]).toContain('cancelled');
  });
});

describe('canDelete', () => {
  it('requires the acknowledgement', () => {
    expect(canDelete(false, false)).toBe(false);
    expect(canDelete(true, false)).toBe(true);
  });

  /** A second tap while the first is in flight would be a second irreversible request. */
  it('refuses while a deletion is already running', () => {
    expect(canDelete(true, true)).toBe(false);
  });
});

describe('deletionOutcomeLines grouping', () => {
  it('folds repeated venues into one counted line, so no line repeats', () => {
    const lines = deletionOutcomeLines({
      transferred: [
        { matchId: 'm1', slug: 'a', venueName: 'Phi Chi Field', newHostName: 'Danny' },
        { matchId: 'm2', slug: 'b', venueName: 'Phi Chi Field', newHostName: 'Danny' },
        { matchId: 'm3', slug: 'c', venueName: 'Phi Chi Field', newHostName: 'Sam' },
        { matchId: 'm4', slug: 'd', venueName: 'Grandville', newHostName: 'Danny' },
      ],
      cancelled: [
        { matchId: 'm5', slug: 'e', venueName: 'Test Pitch', reason: 'host_deleted' },
        { matchId: 'm6', slug: 'f', venueName: 'Test Pitch', reason: 'host_deleted' },
      ],
    });

    expect(lines).toEqual([
      '2 balls at Phi Chi Field are now hosted by Danny.',
      'Phi Chi Field is now hosted by Sam.',
      'Grandville is now hosted by Danny.',
      '2 balls at Test Pitch were cancelled. Everyone who was in has been told.',
    ]);
    expect(new Set(lines).size).toBe(lines.length);
  });
});
