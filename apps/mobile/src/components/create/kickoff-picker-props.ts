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
