import { LOCALE, TIMEZONE } from "@campus-ball/shared/config";
import { zonedDateText, zonedWallTimeToUtc } from "@campus-ball/shared/time";

/**
 * Combine the two native inputs into the instant the contract wants.
 *
 * Both come from `<input type="date">` and `<input type="time">`, which hand back
 * `YYYY-MM-DD` and `HH:MM` in 24-hour form regardless of how the browser displays them —
 * so unlike the mobile screen there is no free-text time to parse, and no way for a host to
 * type "4pm" and mean something the parser does not. Returns null only for an incomplete
 * form or an impossible calendar date.
 */
export function kickoffIso(dateText: string, timeText: string, timeZone: string): string | null {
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
  return zonedWallTimeToUtc({ year, month, day, hour, minute }, timeZone).toISOString();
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
  // Read the date *in the squad's zone* rather than the browser's — near midnight those
  // are different days, and the field is labelled with the squad's local time.
  /**
   * **Six days, not seven, and the missing day is a production incident.**
   *
   * This returned `now + 7 days`, and QStash refuses to hold a message longer than seven
   * days — `412 quota maxDelay exceeded, current limit: 604800`. `attendance_close` is
   * scheduled at kickoff *plus the duration*, so the default asked for seven days and
   * ninety minutes. Every web creation that accepted the default failed, `create` deleted
   * the half-made match, and the host was told "Something went wrong on the match server".
   * **The default path was the failing path**, which is why it read as the feature being
   * broken rather than one date being out of range.
   *
   * `assertCreateTiming` now refuses a far date properly, with a message naming a workable
   * one. This line is about not walking the reader into that refusal on arrival: a default
   * that is invalid the moment the form opens is the same failure as the stale literal this
   * function was written to replace.
   *
   * Still a week-ish, because the reason for it stands — a desk reader is planning next
   * week's game, not tonight's.
   */
  // Explicit rather than inherited, for the same reason `kickoffIso` is: a silent default is how
  // a forgotten call site renders the wrong country.
  //
  // **Still the shared default even now that the form knows the squad — CV-99b, deliberately.**
  // This is the value the date field *starts* on, computed at mount, before the squad list has
  // loaded and therefore before any zone is known. It is a suggestion the host can change, and
  // the only thing it can be wrong about is which calendar day to propose near midnight. The
  // conversion that decides the stored instant reads the squad's zone; that one is truth and this
  // one is a starting point, which is why they legitimately differ.
  return zonedDateText(new Date(now.getTime() + 6 * 24 * 60 * 60_000), TIMEZONE);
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
export function matchEndsLabel(
  kickoffAt: string | null,
  durationText: string,
  timeZone: string,
): string | null {
  const minutes = Number(durationText);
  if (kickoffAt === null || !Number.isInteger(minutes) || minutes <= 0) return null;
  const ends = new Date(new Date(kickoffAt).getTime() + minutes * 60_000);
  const time = new Intl.DateTimeFormat(LOCALE, {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    // Required, not defaulted — CV-99b. This read `TIMEZONE`, so an Accra host who typed a
    // 4:00 PM kickoff was told it ends at 1:30 PM: the sentence disagreed with the field
    // directly above it. Same defect as the conversion, one line further down the screen.
    timeZone,
  }).format(ends);
  return `Ends around ${time} — check-in closes then`;
}
