import { LOCALE } from '@campus-ball/shared/config';

import type { KickoffParts } from '@/view-models/match';

/**
 * How a chosen kickoff reads on screen — CV-50.
 *
 * **Formatted from the parts with no `timeZone` option, and that omission is the fix.** The
 * withdrawn version held a carrier `Date` and formatted it with `timeZone: TIMEZONE`, so a
 * phone in Tokyo showed 03:00 for a match the same screen submitted as 16:00 — the label and
 * the value disagreeing on the one screen whose job is to show you what you picked.
 *
 * The parts already *are* the wall time at the pitch; the carrier below prints them back
 * unchanged.
 */
/**
 * **A UTC carrier formatted in UTC, which is the only construction that cannot alter the
 * parts.** `new Date(year, month, day, hour, minute)` interprets its arguments in the
 * *device's* zone and silently normalises a wall time that zone skips — under `Europe/Berlin`,
 * `2026-03-29 02:30` becomes `03:30`. The label would then show an hour the host never chose,
 * for a time that exists perfectly well in Detroit. Found by Codex New.
 *
 * `Date.UTC` never normalises, and formatting the result in UTC prints the same numbers back.
 */
function partsCarrier(parts: KickoffParts): Date {
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute));
}

export function kickoffDateLabel(parts: KickoffParts): string {
  return new Intl.DateTimeFormat(LOCALE, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(partsCarrier(parts));
}

export function kickoffTimeLabel(parts: KickoffParts): string {
  return new Intl.DateTimeFormat(LOCALE, {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'UTC',
  }).format(partsCarrier(parts));
}
