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

export type ReminderKind =
  | "no_answer_5h"
  | "no_answer_short_2h"
  | "reconfirm_2h"
  | "final_20m"
  | "checkin_nudge"
  | "attendance_close";

/** Kept colon/dash-free because Expo documents those characters as unreliable category ids. */
export const MATCH_CHECK_IN_NOTIFICATION_CATEGORY = "match_checkin";
export const MATCH_CHECK_IN_NOTIFICATION_ACTION = "match_checkin_here";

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
    checkin_nudge: new Date(kickoffAt.getTime() + 10 * 60_000),
    attendance_close: lineupClosesAt(kickoffAt, durationMin),
  };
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
