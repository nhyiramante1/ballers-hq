const HOUR_MS = 60 * 60_000;
export const RATING_FOLLOWUP_DELAY_MS = 3 * HOUR_MS;
export const RATING_FOLLOWUP_REMINDER_GAP_MS = HOUR_MS;

/** Leave at least an hour before the existing four-hours-before-reveal reminder. */
export function ratingFollowupAt(attendanceClose: Date, revealAt: Date): Date | null {
  const at = new Date(attendanceClose.getTime() + RATING_FOLLOWUP_DELAY_MS);
  return at.getTime() < revealAt.getTime() - 4 * HOUR_MS - RATING_FOLLOWUP_REMINDER_GAP_MS ? at : null;
}

/** Recheck the current window, including delayed deliveries and clock/window edits. */
export function ratingFollowupIsDue(attendanceClose: Date, revealAt: Date, now: Date): boolean {
  const at = ratingFollowupAt(attendanceClose, revealAt);
  return at !== null && now >= at &&
    now.getTime() < revealAt.getTime() - 4 * HOUR_MS - RATING_FOLLOWUP_REMINDER_GAP_MS;
}
