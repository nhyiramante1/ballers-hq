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
 * The parts already *are* the wall time at the pitch. Building a `Date` from them in the
 * device's zone and formatting without a zone override prints those same numbers back,
 * wherever the host is standing. No conversion happens, which is the point: there is nothing
 * for a second zone to distort.
 */
function localCarrier(parts: KickoffParts): Date {
  return new Date(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, 0, 0);
}

export function kickoffDateLabel(parts: KickoffParts): string {
  return new Intl.DateTimeFormat(LOCALE, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(localCarrier(parts));
}

export function kickoffTimeLabel(parts: KickoffParts): string {
  return new Intl.DateTimeFormat(LOCALE, {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(localCarrier(parts));
}
