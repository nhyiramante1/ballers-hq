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
