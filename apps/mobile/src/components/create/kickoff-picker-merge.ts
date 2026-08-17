import type { KickoffParts } from '@/view-models/match';

/**
 * How Android's two dialogs fold into the parts the screen holds — CV-50.
 *
 * **Extracted here rather than left inside `kickoff-picker.android.tsx`, because that file
 * cannot be collected by the test runner** — it imports `@expo/ui/jetpack-compose`, whose
 * components call `requireNativeView` at import time. Codex New asked for this split by name,
 * and it is the same reason the storage adapter is platform-split in CV-51: logic that can
 * only be reached through a native module is logic nothing can check.
 */

/**
 * Material 3 reports the chosen calendar day as **UTC midnight**, not as a local date.
 *
 * **This is the blocker that moved every US date back a day.** Selecting 22 August arrives as
 * `2026-08-22T00:00:00Z`, whose *local* fields in Detroit are 21 August at 20:00 — so reading
 * it with `getDate()` recorded the 21st. The UTC fields are the selection; the local ones are
 * an accident of the offset.
 *
 * The time is carried over from what the host already chose, because this dialog answers only
 * the day.
 */
export function mergeAndroidDate(selected: Date, current: KickoffParts): KickoffParts {
  return {
    year: selected.getUTCFullYear(),
    month: selected.getUTCMonth() + 1,
    day: selected.getUTCDate(),
    hour: current.hour,
    minute: current.minute,
  };
}

/**
 * The time dialog reports a wall-clock hour and minute, which arrive in the device's own
 * fields — it is a clock face, not a calendar, so there is no UTC-midnight convention to undo.
 *
 * The date is carried over for the same reason the time is above: seeding it from the current
 * value is what stops confirming a time from silently moving the day.
 */
export function mergeAndroidTime(selected: Date, current: KickoffParts): KickoffParts {
  return {
    year: current.year,
    month: current.month,
    day: current.day,
    hour: selected.getHours(),
    minute: selected.getMinutes(),
  };
}
