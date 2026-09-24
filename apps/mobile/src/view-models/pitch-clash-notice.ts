import type { PitchClash } from '@campus-ball/shared/contract';

/**
 * `plain` is a line of information and `nudge` is amber. Nothing here blocks a save.
 */
export type PitchClashNotice = {
  tone: 'plain' | 'nudge';
  headline: string;
  /** A second line only when it says something the headline does not. */
  detail: string | null;
};

/**
 * **Whose match you are clashing with decides how loud this is — owner, 2026-09-23.**
 *
 * The owner runs intramurals where *"there are often sometimes two to three simultaneous matches"*,
 * so warning on every overlap would train the coordinator to ignore the warning: *"just a nudge
 * would be good instead of constantly disturbing the organiser"*. But the casual organiser about to
 * double-book a field with a squad they have never met *"would definitely want to know"*.
 *
 * **One rule tells those two people apart with no setting to configure:** your own other fixture is
 * your normal Tuesday and reads as plain information; somebody else's match is amber. It degrades
 * correctly in both directions — the coordinator is still told when an outside squad appears on
 * their pitch, and nobody is nagged for deliberately running two of their own games side by side.
 *
 * **An outside match outranks your own**, which is why a mixed overlap is a nudge that keeps your
 * own fixtures as the second line. The rare case is the informative one; burying it under a count
 * of your own bookings would lose exactly the fact worth acting on.
 */
export function pitchClashNotice(
  clashes: readonly PitchClash[],
  kickoffTimeLabel: string,
): PitchClashNotice | null {
  if (clashes.length === 0) return null;
  const others = clashes.filter((clash) => clash.relation === 'other');
  const mine = clashes.length - others.length;

  if (others.length === 0) {
    return { tone: 'plain', headline: `${yoursPhrase(mine)} here at ${kickoffTimeLabel}.`, detail: null };
  }
  return {
    tone: 'nudge',
    headline: `${othersPhrase(others)} at ${kickoffTimeLabel}.`,
    detail: mine === 0 ? null : `${yoursPhrase(mine)} here then too.`,
  };
}

function yoursPhrase(count: number): string {
  return count === 1 ? 'You have another fixture' : `You have ${count} other fixtures`;
}

/**
 * **Naming somebody else's match is a privacy answer, not a wording choice.** `title` is already
 * null for a fixture the viewer could not otherwise see, so this names what it is given and says
 * only that the pitch is taken when it is given nothing — which is enough to make somebody pick
 * another slot.
 */
function othersPhrase(others: readonly PitchClash[]): string {
  if (others.length > 1) return `${others.length} other matches are booked here`;
  const [only] = others;
  return only?.title === null || only === undefined
    ? 'Another match is booked here'
    : `${only.title} is booked here`;
}
