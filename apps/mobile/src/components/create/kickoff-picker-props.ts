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
 * Whether the **device's** zone can represent this wall time at all.
 *
 * **A wall time valid at the pitch can be missing where the host is standing.** Under
 * `Europe/Berlin`, `2026-03-29 02:30` does not exist, so `new Date(...)` silently returns
 * 03:30 — and a native picker seeded with it would display an hour the host never chose while
 * the stored parts said otherwise. Detroit has no such gap that day, so the value is perfectly
 * legitimate; it is only unshowable *there*.
 *
 * Exported and named rather than left implicit because a silent normalisation is precisely
 * what this whole round of review has been about. The policy the pickers apply is in
 * `partsToDisplayCarrier`.
 */
export function isRepresentableOnDevice(parts: KickoffParts): boolean {
  const carrier = partsToLocalDate(parts);
  return carrier.getFullYear() === parts.year
    && carrier.getMonth() + 1 === parts.month
    && carrier.getDate() === parts.day
    && carrier.getHours() === parts.hour
    && carrier.getMinutes() === parts.minute;
}

/**
 * The carrier a native picker is seeded with, and the stated policy when none exists.
 *
 * When the device zone cannot represent the wall time, **the seed falls back to midday on the
 * same calendar day** rather than to whatever the constructor normalises to. Midday exists in
 * every zone, so the *date* the host sees is still the date they chose, and only the clock
 * reads differently — which is the smaller of the two lies available, and it is confined to
 * display: the stored parts are untouched until the host picks something.
 */
export function partsToDisplayCarrier(parts: KickoffParts): Date {
  if (isRepresentableOnDevice(parts)) return partsToLocalDate(parts);
  return new Date(parts.year, parts.month - 1, parts.day, 12, 0, 0, 0);
}

/**
 * The seed Material's **date** dialog wants: the calendar day as UTC midnight.
 *
 * **Separate from the clock carrier, because the two dialogs read their seed differently.**
 * Handing the date dialog a local carrier meant that in Honolulu a local `2026-08-22 23:30`
 * seeded it as `2026-08-23T09:30Z`, so merely opening the dialog selected the 23rd. Found by
 * Codex New; `mergeAndroidDate` already reads the selection back out of UTC fields, so the
 * seed has to speak the same convention.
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
