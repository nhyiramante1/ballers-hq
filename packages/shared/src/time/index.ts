import { TIMEZONE } from '../config';

/**
 * Wall-clock time in a named timezone, and the conversion back to a real instant.
 *
 * **This module exists because the same twelve lines were written three times in one day**,
 * by two different agents, in three packages: the mobile match view-model, the web create
 * screen, and the demo-match seed. All three were correct and none knew about the others.
 * That is the same shape this project consolidated twice before — the reliability predicate
 * declared three times, and the reminder offset written out beside an unused shared module.
 *
 * It lives here rather than in either app because the rule is neither a screen concern nor
 * a server one: it is a fact about the squad's timezone, which is where `TIMEZONE` already
 * lives.
 *
 * **The two-pass structure below is load-bearing and is the part a re-implementation drops.**
 * Getting it wrong is not a rounding error — an earlier version treated "4:30 PM" as
 * `16:30Z`, which was right only because Accra is UTC+0, and stored every Eastern-time match
 * four or five hours out. A football app that lies about kickoff is worse than no app.
 */

export type ZonedParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

/** What an instant looks like on the wall in `timeZone`. */
export function zonedParts(instant: Date, timeZone: string = TIMEZONE): ZonedParts {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant);

  const value = (type: Intl.DateTimeFormatPartTypes): number => {
    const found = parts.find((part) => part.type === type)?.value;
    if (found === undefined) throw new Error(`Could not read ${type} in ${timeZone}`);
    return Number(found);
  };

  return {
    year: value('year'),
    month: value('month'),
    day: value('day'),
    // Some engines render midnight as hour 24 even under h23; normalise before use.
    hour: value('hour') % 24,
    minute: value('minute'),
    second: value('second'),
  };
}

/**
 * Offset of `timeZone` from UTC at a given instant, in milliseconds.
 *
 * `Intl` is the only thing in the platform that knows the DST rules, so we ask it what the
 * instant looks like on the wall there, read that back as if it were UTC, and take the
 * difference.
 */
export function tzOffsetMs(instant: Date, timeZone: string = TIMEZONE): number {
  const parts = zonedParts(instant, timeZone);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return asUtc - instant.getTime();
}

/**
 * Wall-clock time in `timeZone` → the UTC instant it names.
 *
 * Two passes, and the second is not belt-and-braces: the first offset has to be looked up
 * at the wrong instant, because the right one is not known until the offset is. The second
 * pass re-reads the offset at the corrected instant, which is what makes the hour either
 * side of a DST switch come out right. One pass is correct for most of the year and wrong
 * exactly when it is hardest to notice.
 */
export function zonedWallTimeToUtc(
  parts: { year: number; month: number; day: number; hour?: number; minute?: number; second?: number },
  timeZone: string = TIMEZONE,
): Date {
  const wallAsUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour ?? 0,
    parts.minute ?? 0,
    parts.second ?? 0,
  );
  const firstPass = wallAsUtc - tzOffsetMs(new Date(wallAsUtc), timeZone);
  const secondPass = wallAsUtc - tzOffsetMs(new Date(firstPass), timeZone);
  return new Date(secondPass);
}

/**
 * The next occurrence of a weekday at a given hour, on the wall in `timeZone`.
 *
 * Today counts if that hour has not passed yet, which is the behaviour you want for
 * "when does the squad next play" — at 2 PM on a Saturday the answer is today, not next
 * week. `weekday` is 0-indexed from Sunday, matching `Date.getUTCDay`.
 *
 * Lives here rather than beside the demo seed that first needed it: `apps/web` computes
 * this for the seeded match and `apps/mobile` computes it for the in-app example, and
 * those are two packages that cannot import each other. It is also the fourth thing in
 * this file that only exists because the same rule was written twice.
 */
export function nextZonedWeekdayAt(
  weekday: number,
  hour: number,
  now: Date = new Date(),
  timeZone: string = TIMEZONE,
): Date {
  const local = zonedParts(now, timeZone);
  // Walk the calendar in UTC purely as arithmetic on Y/M/D — the zone is reapplied at the
  // end. Doing the day maths on a zoned instant instead would drift across a DST switch.
  const calendar = new Date(Date.UTC(local.year, local.month - 1, local.day));
  let days = (weekday - calendar.getUTCDay() + 7) % 7;
  if (days === 0 && local.hour >= hour) days = 7;
  calendar.setUTCDate(calendar.getUTCDate() + days);
  return zonedWallTimeToUtc(
    {
      year: calendar.getUTCFullYear(),
      month: calendar.getUTCMonth() + 1,
      day: calendar.getUTCDate(),
      hour,
    },
    timeZone,
  );
}

/**
 * `YYYY-MM-DD` for an instant, as read in `timeZone`.
 *
 * Not the browser's date: near midnight those are different days, and every date field in
 * this product is labelled with the squad's local time rather than the reader's.
 */
export function zonedDateText(instant: Date, timeZone: string = TIMEZONE): string {
  const { year, month, day } = zonedParts(instant, timeZone);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${year}-${pad(month)}-${pad(day)}`;
}

/**
 * **Is this string a timezone this runtime can actually format in?**
 *
 * The squad timezone is a `text` column, and an unchecked value in it is not a bad label —
 * it is a thrown `RangeError` inside `Intl.DateTimeFormat` on **every surface that renders a
 * kickoff**, on both apps and the share card. The column is written far less often than it is
 * read, so the check belongs at the write.
 *
 * Asks the runtime rather than carrying a list. A hardcoded set of zone names would be wrong
 * the first time the IANA database gains one, and this file already refuses to keep a second
 * copy of anything it can derive — the reason the module exists at all.
 */
export function isSupportedTimeZone(value: string): boolean {
  const candidate = value.trim();
  if (candidate === '') return false;
  // **A named zone, not an offset.** `Intl` accepts `"+00:00"` -- a test written expecting a
  // refusal is what proved it -- and an offset cannot follow a DST rule. A Detroit squad stored
  // as `-04:00` would read correctly all summer and be an hour wrong every winter, which is the
  // exact class of bug this module was extracted to stop. Named zones start with a letter;
  // offsets start with a sign.
  if (!/^[A-Za-z]/.test(candidate)) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate });
    return true;
  } catch {
    return false;
  }
}

/**
 * The timezone a squad should be stored with, given whatever a client offered.
 *
 * **Falls back rather than throwing**, because the caller is squad creation and the offer comes
 * from `Intl.DateTimeFormat().resolvedOptions().timeZone` on the creator's device. A device
 * that reports something this runtime cannot parse is a reason to seat the squad in the default
 * zone, not a reason to refuse to create it — and the owner can correct a wrong zone later,
 * whereas a refused creation is just a dead end.
 *
 * `undefined` and an unusable string collapse to the same answer deliberately: both mean *we
 * were not told anything we can trust*.
 */
export function resolveSquadTimeZone(offered: string | undefined | null): string {
  const trimmed = offered?.trim();
  return trimmed && isSupportedTimeZone(trimmed) ? trimmed : TIMEZONE;
}

/**
 * The zone this device believes it is in, or `null` when it will not say.
 *
 * **Squad creation is the only caller and it does not ask the person.** Whoever creates a squad
 * is, in practice, where that squad plays, so the device answers correctly without a picker
 * nobody wants to fill in. `resolveSquadTimeZone` still validates it server-side: this is an
 * offer, not a fact.
 *
 * Named rather than inlined because it had two call sites the day it was written, and a spelling
 * that drifts between them is a squad seated in the wrong country.
 */
export function deviceTimeZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}
