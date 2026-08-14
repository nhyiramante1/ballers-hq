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
 * **Not yet the single source of truth.** `apps/web/src/server/qstash/client.ts` still
 * declares its own `reminderTimes`, and CB-6's adjudication imports *that* one. The copies
 * are identical, so nothing renders wrong — but the guarantee above does not hold across
 * the server until CB-8 collapses them. Collapsing it means editing another agent's file,
 * which is why it is a brief rather than part of this commit.
 */

export type ReminderKind = "reconfirm_2h" | "final_20m" | "attendance_close";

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
    reconfirm_2h: dropOutCutoff(kickoffAt),
    final_20m: new Date(kickoffAt.getTime() - FINAL_LEAD_MS),
    attendance_close: new Date(kickoffAt.getTime() + durationMin * 60_000),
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
