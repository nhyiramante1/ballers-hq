import type { KickoffParts } from '@/view-models/match';

/**
 * The contract the three kickoff pickers share — CV-50.
 *
 * **Wall-clock parts, never a `Date`.** The withdrawn first attempt passed a `Date` whose
 * *device-local* fields were meant to carry squad wall time, and then formatted that carrier
 * in the squad zone. Two models in one value: on a phone outside Detroit the label and the
 * submitted instant disagreed, and Codex New found three separate symptoms of it.
 *
 * Parts have one meaning — *the numbers on the clock at the pitch* — so there is nothing to
 * reinterpret. Each platform converts to and from whatever its native picker wants, at the
 * edge, where the conversion is visible.
 */
export type KickoffPickerProps = {
  value: KickoffParts;
  onChange: (next: KickoffParts) => void;
  /**
   * The squad's zone. Whether a typed wall time exists at all is a question about the squad's
   * clock -- 02:30 on a spring-forward morning is real in Accra and does not happen in Detroit --
   * so the native pickers take it too even though only the web fallback validates text.
   */
  timeZone: string;
};

/**
 * Parts as a `Date` for a native picker to display, built in the **device's** zone.
 *
 * The picker shows local fields, so the carrier must be one whose local fields are the parts.
 * Confined to the picker edge and never stored: this is the exact conversion whose leakage
 * into shared state caused the withdrawal.
 */
export function partsToLocalDate(parts: KickoffParts): Date {
  return new Date(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, 0, 0);
}

/**
 * Whether a constructed carrier actually carries the parts it was built from.
 *
 * **Pure and injectable, because the alternative was a test that only passed in one
 * timezone.** The previous version compared `new Date(...)` against the parts inside the
 * function, so asserting it required the runner's OS zone to have a DST gap on the chosen
 * date — `TZ=UTC` failed the test rather than the code. Codex New's second blocker.
 */
export function carrierMatchesParts(carrier: Date, parts: KickoffParts): boolean {
  return carrier.getFullYear() === parts.year
    && carrier.getMonth() + 1 === parts.month
    && carrier.getDate() === parts.day
    && carrier.getHours() === parts.hour
    && carrier.getMinutes() === parts.minute;
}

/**
 * Whether the **device's** zone can represent this wall time at all.
 *
 * A wall time valid at the pitch can be missing where the host is standing: under
 * `Europe/Berlin`, `2026-03-29 02:30` does not exist, though Detroit has no trouble with it.
 * `new Date(...)` silently returns 03:30 for it.
 *
 * **What the pickers do about it is show the parts and wait**, rather than substitute. The
 * previous version picked midday and said so in a docblock — but a named substitution still
 * displays one kickoff while the form submits another, and Android did not even apply it, so
 * the same value read 02:30 in state, 03:30 on Android and 12:00 on iOS. Three answers to one
 * question. Codex New's first blocker, and the right fix was to remove the substitution rather
 * than to document it better.
 */
export function isRepresentableOnDevice(parts: KickoffParts): boolean {
  return carrierMatchesParts(partsToLocalDate(parts), parts);
}

/**
 * The seed Material's **date** dialog wants: the calendar day as UTC midnight.
 *
 * **Separate from the clock carrier, because the two dialogs read their seed differently.**
 * Handing the date dialog a local carrier meant that in Honolulu a local `2026-08-22 23:30`
 * seeded it as `2026-08-23T09:30Z`, so merely opening the dialog selected the 23rd. Found by
 * Codex New; `mergeAndroidDate` reads the selection back out of UTC fields, so the seed has to
 * speak the same convention.
 */
export function partsToUtcCalendarDate(parts: KickoffParts): Date {
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
}

/** The inverse, for a picker that reports a device-local `Date`. */
export function localDateToParts(date: Date): KickoffParts {
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
    hour: date.getHours(),
    minute: date.getMinutes(),
  };
}
