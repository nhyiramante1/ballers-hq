/**
 * When a match's automated reminders fire — and, because the same instant is load-bearing
 * for adjudication, when dropping out stops being free.
 *
 * This lives in `packages/shared` rather than beside the QStash client because two surfaces
 * need it. The server schedules jobs from these times and CB-6 decides `no_show` from
 * `reconfirm_2h`; the mobile match screen has to tell the player that same deadline in
 * words. A second `- 2h` written on the client would drift from the reminder it is named
 * after, and the screen would then promise a grace period the server does not honour —
 * the worst shape of this bug, because the app would be lying rather than merely silent.
 *
 * `reminderTimes` derives `reconfirm_2h` *from* `dropOutCutoff` rather than repeating the
 * arithmetic, so the two cannot disagree even in principle.
 *
 * **This is now the only declaration** (CB-8, 2026-08-13). `qstash/client.ts` re-exports
 * from here and CB-6's adjudication calls `dropOutCountsAsNoShow` rather than comparing
 * timestamps itself. Verified by mutation, not by reading: flipping the `>=` below fails
 * tests in all three vitest projects at once. If a change here fails only `packages`, the
 * server has grown its own copy again.
 */

import { LINEUP_GRACE_MS, lineupClosesAt } from "../match-rules";

/**
 * **The vocabulary as an array, so nothing has to keep a second copy of it by hand.**
 *
 * It was a bare union, and `parseReminderBody` validated the webhook's `kind` against a
 * hand-written list of six string literals. Adding the #273 series to the union therefore
 * compiled perfectly and would have had QStash's own callback answer `400 Invalid reminder
 * payload` for all five new nudges — scheduled, delivered, refused, and silent. A union cannot
 * be iterated at runtime; this can, which is the same reason `ALL_MATCH_STATUSES` exists in
 * `match-rules`.
 */
export const REMINDER_KINDS = [
  "no_answer_5h",
  "no_answer_short_2h",
  "reconfirm_2h",
  "final_20m",
  "checkin_nudge",
  "arrival_nudge_15",
  "arrival_nudge_20",
  "arrival_nudge_30",
  "arrival_nudge_40",
  "arrival_nudge_50",
  "attendance_close",
] as const;

export type ReminderKind = (typeof REMINDER_KINDS)[number];

/** Runtime guard for anything arriving from outside — a webhook body, most of all. */
export function isReminderKind(value: unknown): value is ReminderKind {
  return typeof value === "string" && (REMINDER_KINDS as readonly string[]).includes(value);
}

/** Kept colon/dash-free because Expo documents those characters as unreliable category ids. */
export const MATCH_CHECK_IN_NOTIFICATION_CATEGORY = "match_checkin";
export const MATCH_CHECK_IN_NOTIFICATION_ACTION = "match_checkin_here";

/**
 * **The other two answers to "where are you" — #273.**
 *
 * Three actions, not five. The owner's card asked for an ETA of 5, 10 or 20 minutes; as separate
 * buttons that is five actions on one notification, and iOS surfaces only the first couple before
 * a reader has to expand it. The one answer that must never be buried is the one that frees a
 * place, so "on my way" opens the app to pick its ETA and every answer stays one tap from the
 * lock screen.
 *
 * **Both open the app rather than acting from the notification**, and for `NOT_COMING` that is a
 * feature rather than a limitation: after kickoff this lands inside the late-drop window and
 * records a no-show, so it must not be a thing you can do by accident with one thumb on a lock
 * screen. The app states the cost and asks again.
 */
export const MATCH_ON_MY_WAY_NOTIFICATION_ACTION = "match_checkin_omw";
export const MATCH_NOT_COMING_NOTIFICATION_ACTION = "match_checkin_out";

/**
 * Every action on the check-in category, as an array.
 *
 * Exported so the client's action-to-destination map can be a `Record` over this union and an
 * action registered on the notification without a destination fails to compile — rather than
 * becoming a button that opens the match screen and leaves the person unsure which one they
 * pressed. Same reason `REMINDER_KINDS` exists.
 */
export const MATCH_CHECK_IN_ACTIONS = [
  MATCH_CHECK_IN_NOTIFICATION_ACTION,
  MATCH_ON_MY_WAY_NOTIFICATION_ACTION,
  MATCH_NOT_COMING_NOTIFICATION_ACTION,
] as const;
export type MatchCheckInAction = (typeof MATCH_CHECK_IN_ACTIONS)[number];

export function isMatchCheckInAction(value: string): value is MatchCheckInAction {
  return (MATCH_CHECK_IN_ACTIONS as readonly string[]).includes(value);
}

/** The ETAs offered once "on my way" has opened the app. The owner's three. */
export const ARRIVAL_ETA_MINUTES = [5, 10, 20] as const;
export type ArrivalEtaMinutes = (typeof ARRIVAL_ETA_MINUTES)[number];

/**
 * Narrows a column read to the three the contract admits.
 *
 * `on_my_way_eta_min` is a plain `integer` with a check constraint, so Postgres guarantees the
 * value and TypeScript cannot see that it does. Rather than loosen the contract to `number` —
 * which would let a client render "47 min" that nothing in the product can produce — the
 * projection narrows here and maps anything else to `null`. **Showing no ETA is the right failure
 * for an impossible one:** the line is a courtesy, and a silent omission beats a number the squad
 * would have to decide whether to trust.
 */
export function isArrivalEtaMinutes(value: unknown): value is ArrivalEtaMinutes {
  return typeof value === "number" && (ARRIVAL_ETA_MINUTES as readonly number[]).includes(value);
}

const NO_ANSWER_LEAD_MS = 5 * 60 * 60_000;
const RECONFIRM_LEAD_MS = 2 * 60 * 60_000;
const FINAL_LEAD_MS = 20 * 60_000;

/**
 * The instant after which a drop-out is recorded as a `no_show`. Before it, tapping "I'm
 * out" leaves no mark at all — the owner's rule is *free until the re-confirm reminder,
 * counted after it*, because the honest signal frees a waitlist spot and must not be
 * punished as hard as silence.
 *
 * Takes only `kickoffAt`: the cutoff is anchored to the start of the match, not its end,
 * so a longer match does not buy a later deadline.
 */
export function dropOutCutoff(kickoffAt: Date): Date {
  return new Date(kickoffAt.getTime() - RECONFIRM_LEAD_MS);
}

export function reminderTimes(kickoffAt: Date, durationMin: number): Record<ReminderKind, Date> {
  return {
    no_answer_5h: new Date(kickoffAt.getTime() - NO_ANSWER_LEAD_MS),
    no_answer_short_2h: dropOutCutoff(kickoffAt),
    reconfirm_2h: dropOutCutoff(kickoffAt),
    final_20m: new Date(kickoffAt.getTime() - FINAL_LEAD_MS),
    // All six arrival nudges, `checkin_nudge` among them, derived from `ARRIVAL_NUDGE_SERIES`
    // rather than written out again here. `times.checkin_nudge` still resolves by that key, so
    // the screens and the qstash verifier that already read it are untouched.
    ...Object.fromEntries(arrivalNudgeSchedule(kickoffAt).map((entry) => [entry.kind, entry.at])) as
      Record<ArrivalNudgeKind, Date>,
    attendance_close: lineupClosesAt(kickoffAt, durationMin),
  };
}

/**
 * **How long we keep asking the people who said they were coming — #273, owner 2026-10-18.**
 *
 * Kickoff was 5 PM and much of the squad arrived long after it; the squad's own answer was to
 * ring people one by one. So this is not a reminder, it is that phone round: it only ever reaches
 * a player who is **confirmed and has not arrived**, and it stops the moment they have.
 *
 * **Why a list of kinds rather than one kind fired six times.** `reminderDeduplicationId` is
 * `${matchId}_${kind}`, and that determinism is the thing standing between a squad and a
 * duplicated push — so two messages that must both arrive cannot share a kind. `+10` keeps the
 * existing `checkin_nudge` name: it is already live, already scheduled by `reminderTimes`, and
 * renaming it would orphan dedup ids for matches that have messages in flight.
 *
 * **The gaps widen on purpose.** Tight at the start (10, 15, 20) while somebody is plausibly on
 * their way and a nudge is useful, then every ten minutes to +50, because past that point a
 * person who has answered nothing is not going to be talked into it by a seventh notification.
 * The owner set the schedule; the shape of it is the reason it stops at +50 rather than running
 * to full time.
 */
export const ARRIVAL_NUDGE_SERIES: ReadonlyArray<{
  kind: Extract<ReminderKind,
    | "checkin_nudge" | "arrival_nudge_15" | "arrival_nudge_20"
    | "arrival_nudge_30" | "arrival_nudge_40" | "arrival_nudge_50">;
  minutesAfterKickoff: number;
}> = [
  { kind: "checkin_nudge", minutesAfterKickoff: 10 },
  { kind: "arrival_nudge_15", minutesAfterKickoff: 15 },
  { kind: "arrival_nudge_20", minutesAfterKickoff: 20 },
  { kind: "arrival_nudge_30", minutesAfterKickoff: 30 },
  { kind: "arrival_nudge_40", minutesAfterKickoff: 40 },
  { kind: "arrival_nudge_50", minutesAfterKickoff: 50 },
];

export type ArrivalNudgeKind = (typeof ARRIVAL_NUDGE_SERIES)[number]["kind"];

/**
 * True for every kind in the series, so callers branch on the family rather than on six names.
 *
 * **Takes `undefined` deliberately.** The recipient query in `notify.ts` has an optional `kind`,
 * and the literal comparison this replaced (`kind !== "checkin_nudge"`) quietly treated a missing
 * kind as "not a nudge" and applied no arrival filter. Narrowing the parameter would have pushed
 * that decision out to each call site as a `kind === undefined ||` prefix, where the next caller
 * would have to rediscover which way round it goes.
 */
export function isArrivalNudge(kind: ReminderKind | undefined): kind is ArrivalNudgeKind {
  return ARRIVAL_NUDGE_SERIES.some((entry) => entry.kind === kind);
}

/**
 * The series as `{ kind, at }`, the shape `scheduleMatchReminders` already spreads.
 *
 * Deliberately **not** folded into `reminderTimes`: that returns one `Date` per kind and is read
 * by screens that want a single named instant. `unansweredReminderSchedule` set the precedent for
 * a family that computes its own times, and this follows it.
 */
export function arrivalNudgeSchedule(
  kickoffAt: Date,
): Array<{ kind: ArrivalNudgeKind; at: Date }> {
  return ARRIVAL_NUDGE_SERIES.map((entry) => ({
    kind: entry.kind,
    at: new Date(kickoffAt.getTime() + entry.minutesAfterKickoff * 60_000),
  }));
}

/**
 * How many minutes after kickoff a given nudge in the series speaks for.
 *
 * The push copy says "it has been {M} minutes" and that number must be the *scheduled* offset,
 * not the delivery time. QStash guarantees not-before, not punctuality, so a message delayed by a
 * retry would otherwise claim a lateness its own schedule contradicts.
 */
export function arrivalNudgeMinutes(kind: ArrivalNudgeKind): number {
  return ARRIVAL_NUDGE_SERIES.find((entry) => entry.kind === kind)?.minutesAfterKickoff ?? 0;
}

/**
 * **The pool, and why the choice is an index rather than a shuffle.**
 *
 * The owner asked for a different message each time, never repeating for that player. A random
 * pick satisfies "different" only on average and would need per-player history stored somewhere
 * to satisfy "never repeating" — a column, or an events scan, for a cosmetic decision. Indexing
 * the pool by the nudge's own position in the series gives both properties for free: the series
 * is ordered and finite, so player A's third nudge is pool[2] and can never be pool[0] again.
 *
 * The pool therefore has to be at least as long as `ARRIVAL_NUDGE_SERIES`, and a test asserts it.
 *
 * Every line ends in a question, because every one of these carries the two answer buttons and a
 * statement would make them look decorative.
 */
const ARRIVAL_NUDGE_POOL: ReadonlyArray<(ctx: ArrivalNudgeContext) => string> = [
  (c) => `${c.waiting} are already at ${c.venueName}. On your way?`,
  (c) => `${c.waiting} teammates are counting on you. Still planning to show up?`,
  (c) => `It has been ${c.minutes} minutes since kickoff. Still coming?`,
  (c) => `The game is on at ${c.venueName}. Coming, or out for today?`,
  (c) => `Still ${c.minutes} minutes in and no sign of you. Are you on your way?`,
  (c) => `Last call — ${c.waiting} are playing at ${c.venueName}. In or out?`,
];

export type ArrivalNudgeContext = {
  /** Confirmed players who have actually arrived. Never includes the person being asked. */
  waiting: number;
  minutes: number;
  venueName: string;
};

/**
 * The body for one nudge in the series. Pure, so the copy is assertable without a database.
 *
 * Falls back to the last line rather than throwing on an index past the pool: a missing nudge is
 * a worse outcome than a repeated sentence, and `arrivalNudgePoolCoversSeries` already fails the
 * build if the pool is ever shorter than the series.
 */
export function arrivalNudgeBody(kind: ArrivalNudgeKind, ctx: ArrivalNudgeContext): string {
  const index = ARRIVAL_NUDGE_SERIES.findIndex((entry) => entry.kind === kind);
  const line = ARRIVAL_NUDGE_POOL[index] ?? ARRIVAL_NUDGE_POOL[ARRIVAL_NUDGE_POOL.length - 1];
  return line!(ctx);
}

/** Exported so a test, not a reviewer's memory, is what keeps the pool long enough. */
export function arrivalNudgePoolCoversSeries(): boolean {
  return ARRIVAL_NUDGE_POOL.length >= ARRIVAL_NUDGE_SERIES.length;
}

/**
 * Whether a drop-out taken *now* would be recorded. Exported so the screen and the server
 * ask the same question rather than each comparing timestamps in its own direction — an
 * inverted comparison here reads identically to a correct one and is invisible in review.
 *
 * At the cutoff exactly, the drop-out counts. CB-6's server-side predicate marks a player
 * whose last `out` was "at or after" the cutoff, and this is the same boundary.
 */
export function dropOutCountsAsNoShow(kickoffAt: Date, now: Date): boolean {
  return now.getTime() >= dropOutCutoff(kickoffAt).getTime();
}

/**
 * QStash refuses to hold a message longer than this, and it is the reason match creation
 * from the web returned a 500 for anyone who accepted the default date.
 *
 * **The failure, in the words QStash used:**
 *
 *     412 {"error":"quota maxDelay exceeded, current limit: 604800"}
 *
 * 604800 seconds is seven days. `attendance_close` is scheduled at **kickoff plus the
 * match duration**, so a kickoff exactly seven days out asks QStash to hold a message for
 * seven days *and ninety minutes*. The web create form defaulted to exactly seven days, so
 * the happy path was the failing path: the first two reminders published fine, the third
 * was refused, `publishReminderPair` compensated by cancelling the first two, and `create`
 * deleted the half-made match and surfaced "Something went wrong on the match server".
 *
 * Mobile never hit it because its default kickoff is today or tomorrow — which is why this
 * looked like a web-only bug rather than the scheduling constraint it is.
 *
 * **A limit rather than a guess.** The number is quoted by the API in its own refusal, so
 * it is checked against the real thing instead of read off documentation. It is an account
 * limit, so a plan change could raise it; the constant is named for what it is so that a
 * future reader knows what to re-check rather than assuming seven days is a law.
 */
export const QSTASH_MAX_DELAY_MS = 604_800 * 1000;

/**
 * The last instant this match's reminders can still be scheduled, given when it is now.
 *
 * Includes the twenty-minute closing grace, expressed as the latest permissible scheduled end
 * rather than as a kickoff cap, because it is the
 * end that breaches the limit: `attendance_close` is the last message and it fires after the
 * final whistle, so a check written against kickoff alone would let a match through whose
 * closing job cannot be scheduled — which is exactly the shape of the original bug.
 */
export function latestSchedulableEnd(now: Date): Date {
  return new Date(now.getTime() + QSTASH_MAX_DELAY_MS - LINEUP_GRACE_MS);
}

/**
 * Whether every reminder for this match can actually be registered.
 *
 * Takes the scheduled end and includes closing grace. Pure, so both the
 * server guard and the create forms can ask the same question and cannot drift.
 */
export function remindersAreSchedulable(matchEndsAt: Date, now: Date): boolean {
  return matchEndsAt.getTime() + LINEUP_GRACE_MS - now.getTime() <= QSTASH_MAX_DELAY_MS;
}
