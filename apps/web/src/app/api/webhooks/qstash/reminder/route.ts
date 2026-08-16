import { getDb } from "@campus-ball/db";
import { apiResponse } from "@/server/http";
import { adjudicateNoShows } from "@/server/match/attendance";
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
    return { status };
  });
}
