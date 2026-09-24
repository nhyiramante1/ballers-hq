import type { DeleteAccountOutcome } from '@campus-ball/shared/contract';

/**
 * What deleting an account does, and what it did — CV-57's screen half.
 *
 * **The consequences are data rather than markup because they are decisions, not copy.** Every
 * line below is an owner decision recorded in `QUESTIONS.md` §5b, and a screen that drops one is
 * a screen that got somebody's consent to something they were not told about. Held here so a
 * test can assert they are all present, which is the only check available — CV-56 means nothing
 * renders the screen.
 */

/** One consequence, in the order somebody should meet them. */
export type DeletionConsequence = { heading: string; detail: string };

/**
 * **Ordered by what it costs the person reading, not by mechanism.** Their own identity first,
 * then what other people see, then what happens to other people's matches, then the part that
 * is irreversible in a way the rest is not.
 */
export const DELETION_CONSEQUENCES: readonly DeletionConsequence[] = [
  {
    heading: 'Your name, email and photo are removed',
    detail: 'Your sign-in is severed immediately. You will be signed out and cannot sign back into this account.',
  },
  {
    heading: 'You appear as “Former player” on past matches',
    detail: 'Your attendance record stays so everybody else’s history stays true — but it is no longer attached to you.',
  },
  {
    heading: 'Matches you are hosting are handed over or called off',
    detail: 'A ball you are playing in goes to the most reliable eligible player. For neutral fixtures you organise, you choose below; doing nothing returns one to the first squad that accepted, or it is cancelled. Either way the people affected are told.',
  },
  {
    heading: 'This is immediate, and signing up again starts from zero',
    detail: 'There is no grace period and nothing to undo. A new account is a new person with no matches and no reliability.',
  },
];

/**
 * What the deletion actually did to other people's matches, as sentences.
 *
 * **Shown because a deletion is not only about the person doing it.** Sub-decision 1 is that a
 * transfer or a cancellation must reach the people it affects; this is the half of that promise
 * the person who caused it can see. Returning `[]` when nothing moved is meaningful and is
 * rendered as such — "nothing happened to anybody else" is information, not an empty state.
 */
export function deletionOutcomeLines(outcome: DeleteAccountOutcome): string[] {
  return [
    ...outcome.transferred.map(
      (entry) => `${entry.venueName} is now hosted by ${entry.newHostName}.`,
    ),
    ...outcome.cancelled.map(
      (entry) => `${entry.venueName} was cancelled. Everyone who was in has been told.`,
    ),
  ];
}

/**
 * Whether the destructive action may be taken yet.
 *
 * **A deliberate second step, and not a typed phrase.** §5b decided "immediate, with a
 * confirmation screen that names the consequences" — so the gate is having been shown them, not
 * a spelling test. Requiring somebody to type DELETE would add friction that reads as a warning
 * while protecting nothing the acknowledgement does not already protect.
 */
export function canDelete(acknowledged: boolean, pending: boolean): boolean {
  return acknowledged && !pending;
}

/**
 * Where to go once the account is gone, and what to do with the stack first — CV-71.
 *
 * **This is a view-model function because the bug it fixes was a screen decision nothing could
 * test.** The delete screen replaced its own entry with `/sign-in` and left `/account` beneath
 * it; `signInLanding` then sends you *back* when `router.canGoBack()` is true, so the owner
 * signed in on a new account and landed on the account screen of the one they had just deleted,
 * still rendering its state because it had never unmounted. Nothing failed — CV-56 means no test
 * renders that screen — and it took a device to find.
 *
 * **The rule, stated so it can be asserted: after a deletion, nothing from before it may remain
 * reachable.** The destination is now the neutral real/demo entry choice as well: deleting one
 * account does not imply that the next thing the reader wants is another account.
 */
export function postDeletionNavigation(canDismiss: boolean): {
  dismissAll: boolean;
  href: '/entry';
} {
  return { dismissAll: canDismiss, href: '/entry' };
}
