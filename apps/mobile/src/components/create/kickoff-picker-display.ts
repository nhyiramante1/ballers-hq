import type { KickoffParts } from '@/view-models/match';

import { isRepresentableOnDevice, partsToLocalDate } from './kickoff-picker-props';

/**
 * What the iOS picker puts on screen, and in what role — CV-50, round six.
 *
 * **Extracted so a test can reach it**, for the same reason `kickoff-picker-merge.ts` was:
 * `kickoff-picker.ios.tsx` imports `@expo/ui/swift-ui`, so nothing in it can be collected.
 * The rule this file exists to enforce is a *composition* rule, and composition was where the
 * last blocker lived — the parts were right, the arrangement of them was not.
 */

/**
 * A carrier the pickers are seeded with, and whether it is the value or merely a place to
 * start from.
 *
 * **`current` means the carrier *is* the kickoff**; the picker showing it is showing the form's
 * value. **`replacement` means it is not** — it exists only because a native control cannot open
 * on nothing, and the host has explicitly asked to choose again.
 */
export type KickoffCarrier = {
  carrier: Date;
  role: 'current' | 'replacement';
};

export type KickoffDisplay = {
  /**
   * The parts, always. There is no state in which the exact value leaves the screen — that was
   * round six's blocker: one tap dropped this label and left a noon carrier as the only time
   * visible, while the form still held (and Create would still submit) the original.
   */
  exact: KickoffParts;
  /** The native controls, when there are any. `null` before the host asks to reselect. */
  pickers: KickoffCarrier | null;
};

/**
 * **Noon, and only ever as a `replacement`.** A wall time valid at the pitch can be missing
 * where the host is standing — `2026-03-29 02:30` does not exist under `Europe/Berlin` — and
 * SwiftUI's `DatePicker` must be seeded with a real device instant. There is none for such a
 * value, so the control cannot open on it.
 *
 * The answer is not to pick a substitute and show it as the kickoff (that was the first
 * blocker) nor to hide the kickoff behind the substitute (that was round six's). It is to keep
 * the parts on screen and let noon be what it actually is: where a *new* choice starts.
 */
function replacementSeed(parts: KickoffParts): Date {
  return new Date(parts.year, parts.month - 1, parts.day, 12, 0, 0, 0);
}

/**
 * `representable` is injected for the reason the branch already learned once: a test that has
 * to arrange a real DST gap can only assert what the *runner's* OS zone happens to do, and this
 * machine's zone is fixed and shares Detroit's offset. Passing the predicate keeps every
 * assertion below true in every zone.
 */
export function kickoffDisplay(
  value: KickoffParts,
  reselecting: boolean,
  representable: (parts: KickoffParts) => boolean = isRepresentableOnDevice,
): KickoffDisplay {
  if (representable(value)) {
    return { exact: value, pickers: { carrier: partsToLocalDate(value), role: 'current' } };
  }

  return {
    exact: value,
    pickers: reselecting ? { carrier: replacementSeed(value), role: 'replacement' } : null,
  };
}
