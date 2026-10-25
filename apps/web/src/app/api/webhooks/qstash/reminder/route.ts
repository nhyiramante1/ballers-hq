import { getDb } from "@campus-ball/db";
import { apiResponse } from "@/server/http";
import { adjudicateNoShows } from "@/server/match/attendance";
import {
  failedReminderPushResult,
  isReminderMatchState,
  recordReminderDeliveryEvent,
  sendReminderPush,
  sendsPush,
  type ReminderPushResult,
} from "@/server/push/notify";
import { apnsSender } from "@/server/push/runtime";
import { qstashClientFromEnv } from "@/server/qstash/client";
import {
  parseReminderBody,
  recordReminderDue,
  scheduleRatingReveal,
} from "@/server/qstash/service";
import { verifiedQStashBody } from "@/server/qstash/webhook";

export async function POST(request: Request) {
  return apiResponse(async () => {
    const body = await verifiedQStashBody(request);
    const reminder = parseReminderBody(body);
    const db = getDb();
    /**
     * **Resolved before the due marker, and the ordering is the fix.** `recordReminderDue`
     * writes a durable `reminder.*.due` event; anything that throws after it turns QStash's
     * retry into a `duplicate`, which deliberately sends nothing — so a misconfigured
     * `APNS_ENVIRONMENT` would have cost the first reminder permanently and reported a 500
     * that looked retryable. Failing first means the retry can still deliver. Codex New found
     * this by making `apnsSender()` throw and watching the due row land anyway.
     *
     * **Only for kinds that would send.** `attendance_close` carries no push, and making it
     * fail on a push misconfiguration would block adjudication — the one durable thing that
     * reminder exists to do. `sendsPush` and the copy come from one declaration, so the two
     * questions cannot drift apart.
     */
    const sender = sendsPush(reminder.kind) ? apnsSender() : null;
    const ratingScheduler = reminder.kind === "attendance_close" ? qstashClientFromEnv() : null;

    const claim = await recordReminderDue(db, reminder);
    if (reminder.kind === "attendance_close" && ratingScheduler &&
        (claim.disposition === "due" || claim.disposition === "duplicate")) {
      await scheduleRatingReveal(db, ratingScheduler, reminder.matchId);
    }
    // Scheduling may fail after the due marker commits. Adjudication and its prompt claims
    // are idempotent, so a retry must still finish attendance close.
    if ((claim.disposition === "due" || claim.disposition === "duplicate") && reminder.kind === "attendance_close") {
      await adjudicateNoShows(db, { matchId: reminder.matchId });
    }
    /**
     * CB-14 part 3. **Only on `due`** — `duplicate` is a QStash retry of a reminder already
     * delivered, `skipped` is a match the reminder no longer applies to, and both mean no
     * send. The guard is here rather than inside the sender because `recordReminderDue`
     * already answers the question transactionally, and a second opinion computed elsewhere
     * is how the two drift.
     *
     * `push` is reported in the response so a QStash log distinguishes "sent to nobody" from
     * "not configured" — the two look identical from outside and only one is a problem.
     */
    let push: ReminderPushResult | null = null;
    if (claim.disposition === "due" && sender && isReminderMatchState(claim.status)) {
      try {
        push = await sendReminderPush(db, {
          matchId: reminder.matchId,
          kind: reminder.kind,
          status: claim.status,
          sender,
        });
      } catch {
        // The due marker has committed, so a 500 cannot retry this fan-out. Contain the
        // failure, record it below, and keep the webhook's response honest about what happened.
        console.error("[push] Reminder delivery failed before APNs results were available", {
          matchId: reminder.matchId,
          kind: reminder.kind,
        });
        push = failedReminderPushResult();
      }
    }
    if (claim.disposition === "due" && sendsPush(reminder.kind) &&
        isReminderMatchState(claim.status)) {
      await recordReminderDeliveryEvent(db, {
        matchId: reminder.matchId,
        kind: reminder.kind,
        status: claim.status,
        confirmed: claim.confirmed,
        minPlayers: claim.minPlayers,
        ...(reminder.scheduledFor ? { scheduledFor: reminder.scheduledFor } : {}),
        result: push,
      });
    }
    return { status: claim.disposition, push };
  });
}
