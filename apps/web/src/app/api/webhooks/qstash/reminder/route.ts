import { getDb } from "@campus-ball/db";
import { apiResponse } from "@/server/http";
import { adjudicateNoShows } from "@/server/match/attendance";
import { sendReminderPush } from "@/server/push/notify";
import { apnsSender } from "@/server/push/runtime";
import { parseReminderBody, recordReminderDue } from "@/server/qstash/service";
import { verifiedQStashBody } from "@/server/qstash/webhook";

export async function POST(request: Request) {
  return apiResponse(async () => {
    const body = await verifiedQStashBody(request);
    const reminder = parseReminderBody(body);
    const db = getDb();
    const status = await recordReminderDue(db, reminder);
    if (status === "due" && reminder.kind === "attendance_close") {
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
    const sender = status === "due" ? apnsSender() : null;
    const push = sender
      ? await sendReminderPush(db, { matchId: reminder.matchId, kind: reminder.kind, sender })
      : null;
    return { status, push };
  });
}
