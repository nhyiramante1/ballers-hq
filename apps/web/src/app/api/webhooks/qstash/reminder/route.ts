import { getDb } from "@campus-ball/db";
import { ApiError } from "@/server/errors";
import { apiResponse } from "@/server/http";
import { adjudicateNoShows } from "@/server/match/attendance";
import { parseReminderBody, recordReminderDue } from "@/server/qstash/service";
import { verifyQStashSignature } from "@/server/qstash/signature";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

export async function POST(request: Request) {
  return apiResponse(async () => {
    const body = await request.text();
    const signature = request.headers.get("upstash-signature");
    if (!signature) throw new ApiError("unauthorized", "Missing QStash signature");
    // Missing signing keys are a server configuration failure, not evidence that the
    // caller forged a signature. Resolve them outside the verification catch so Next
    // returns a 500 and the deployment is diagnosed instead of endlessly retrying a 401.
    const currentSigningKey = required("QSTASH_CURRENT_SIGNING_KEY");
    const nextSigningKey = required("QSTASH_NEXT_SIGNING_KEY");
    try {
      verifyQStashSignature({
        signature,
        body,
        url: request.url,
        currentSigningKey,
        nextSigningKey,
      });
    } catch {
      throw new ApiError("unauthorized", "Invalid QStash signature");
    }
    const reminder = parseReminderBody(body);
    const db = getDb();
    const status = await recordReminderDue(db, reminder);
    if (status === "due" && reminder.kind === "attendance_close") {
      await adjudicateNoShows(db, { matchId: reminder.matchId });
    }
    return { status };
  });
}
