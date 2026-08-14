import { LOCALE, TIMEZONE } from "@campus-ball/shared/config";

/**
 * Offset of `timeZone` from UTC at a given instant, in milliseconds.
 *
 * Intl is the only thing in the platform that knows the DST rules, so we ask it what the
 * instant looks like on the wall in that zone, read that back as if it were UTC, and the
 * difference is the offset.
 */
function tzOffsetMs(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  // Some engines render midnight as hour 24; normalise before reconstructing.
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"), get("second"));
  return asUtc - instant.getTime();
}

/**
 * Wall-clock time in the squad's zone → a real UTC instant.
 *
 * **This is the second copy of this rule in the repo** — `apps/mobile/src/view-models/match.ts`
 * has the same two-pass conversion. It is duplicated rather than shared because
 * `packages/shared` is not mine to add a module to, and it is flagged rather than left
 * quiet because this project has already paid twice for exactly this shape: the reliability
 * predicate declared three times, and the reminder offset written out in two places while a
 * shared module sat unused. Both were consolidated. This should be the third.
 *
 * The two-pass structure is load-bearing, not incidental: the first offset is looked up at
 * the wrong instant because the real one is not known yet, so the second pass re-reads it at
 * the corrected instant. That is what makes the hour either side of a DST switch come out
 * right, and it is what a re-implementation would most likely drop.
 */
function zonedWallTimeToUtc(year: number, month: number, day: number, hour: number, minute: number): Date {
  const wallAsUtc = Date.UTC(year, month - 1, day, hour, minute);
  const firstPass = wallAsUtc - tzOffsetMs(new Date(wallAsUtc), TIMEZONE);
  const secondPass = wallAsUtc - tzOffsetMs(new Date(firstPass), TIMEZONE);
  return new Date(secondPass);
}

/**
 * Combine the two native inputs into the instant the contract wants.
 *
 * Both come from `<input type="date">` and `<input type="time">`, which hand back
 * `YYYY-MM-DD` and `HH:MM` in 24-hour form regardless of how the browser displays them —
 * so unlike the mobile screen there is no free-text time to parse, and no way for a host to
 * type "4pm" and mean something the parser does not. Returns null only for an incomplete
 * form or an impossible calendar date.
 */
export function kickoffIso(dateText: string, timeText: string): string | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateText.trim());
  const timeMatch = /^(\d{1,2}):(\d{2})$/.exec(timeText.trim());
  if (!dateMatch || !timeMatch) return null;

  const [, yearText, monthText, dayText] = dateMatch;
  const [, hourText, minuteText] = timeMatch;
  if (!yearText || !monthText || !dayText || !hourText || !minuteText) return null;

  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  if (hour > 23 || minute > 59) return null;

  // Validate the calendar date against a UTC construction first — Feb 30 has to be
  // rejected before we start converting zones.
  const probe = new Date(Date.UTC(year, month - 1, day, hour, minute));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) {
    return null;
  }
  return zonedWallTimeToUtc(year, month, day, hour, minute).toISOString();
}

/**
 * What the date field starts on: a week out, in the squad's zone.
 *
 * **This is the one place the web screen deliberately differs from mobile**, and the
 * reasoning is the brief's own: on a phone you call a ball when you are about to play, so
 * mobile opening on a near date is right. At a desk you are planning — the likely web
 * caller is scheduling next week's game, not tonight's. A week out is a better first guess
 * for that reader and is still one tap from any other date in a native picker.
 *
 * Computed rather than a literal. Mobile hard-codes `2026-08-22`, which is a fixed instant
 * quietly ageing into the past; a default that becomes invalid on its own is worse than a
 * blank field.
 */
export function defaultKickoffDate(now = new Date()): string {
  const week = new Date(now.getTime() + 7 * 24 * 60 * 60_000);
  // Read the date *in the squad's zone* rather than the browser's — near midnight those
  // are different days, and the field is labelled with the squad's local time.
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(week);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** 16:00 in the squad's zone — after classes, same as the mobile default. */
export const DEFAULT_KICKOFF_TIME = "16:00";

/**
 * "Ends around 5:30 PM", or null when the inputs are not yet a real time.
 *
 * Silent rather than complaining: the kickoff fields carry their own validation and a
 * second message about the same half-typed input is noise.
 *
 * Worth showing at all because `kickoffAt + durationMin` is the check-in window, and as of
 * CB-6 it is also the moment a confirmed player who never checked in is marked `no_show` —
 * so a wrong duration does not merely mislabel the match, it marks people absent who were
 * still on the pitch.
 */
export function matchEndsLabel(kickoffAt: string | null, durationText: string): string | null {
  const minutes = Number(durationText);
  if (kickoffAt === null || !Number.isInteger(minutes) || minutes <= 0) return null;
  const ends = new Date(new Date(kickoffAt).getTime() + minutes * 60_000);
  const time = new Intl.DateTimeFormat(LOCALE, {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: TIMEZONE,
  }).format(ends);
  return `Ends around ${time} — check-in closes then`;
}
