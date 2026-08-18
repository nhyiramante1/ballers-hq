import { describe, expect, it } from 'vitest';
import type { DeleteAccountOutcome } from '@campus-ball/shared/contract';

import {
  DELETION_CONSEQUENCES,
  canDelete,
  deletionOutcomeLines,
  postDeletionNavigation,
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

describe('postDeletionNavigation', () => {
  /**
   * **CV-71, found on a device and not by anything here.** Replacing only the top entry left
   * `/account` in the stack, and `signInLanding` returns you *back* when it can — so signing in
   * on a new account landed on the deleted account's screen, still showing its data.
   */
  it('empties the stack when there is anything to dismiss', () => {
    expect(postDeletionNavigation(true)).toEqual({ dismissAll: true, href: '/sign-in' });
  });

  it('does not try to dismiss what is not there', () => {
    expect(postDeletionNavigation(false)).toEqual({ dismissAll: false, href: '/sign-in' });
  });
});
