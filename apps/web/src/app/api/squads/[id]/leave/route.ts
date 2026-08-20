import { getDb } from "@campus-ball/db";
import { leaveSquadOutcomeSchema } from "@campus-ball/shared";
import { apiResponse, parseId, requireUserId } from "@/server/http";
import { qstashClientFromEnv } from "@/server/qstash/client";
import { cancelScheduledMatchReminders } from "@/server/qstash/service";
import { cancelledMatchIds, leaveSquad } from "@/server/squad/leave";
import { notifyCurrentHostTransferred, notifyMatchCancelled } from "@/server/push/match-events";
import { apnsSender } from "@/server/push/runtime";

/**
 * `POST /api/squads/[id]/leave` — self-service, and it may change other people's evening.
 *
 * Returns the outcome rather than an acknowledgement, which is the whole reason
 * `leaveSquadOutcomeSchema` exists: a transfer or a cancellation caused by somebody leaving
 * must never be silent, and until CB-14's notification path lands the only thing that can say
 * what happened is the screen in front of the person who caused it.
 *
 * `POST` rather than `DELETE`: this is not the removal of a resource addressed by the path —
 * it creates transfers and cancellations, and returns what it did.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const { id } = await params;
    const squadId = parseId(id);
    const db = getDb();
    // Resolve configuration before the transaction. A configuration error must not turn a
    // completed departure into a 500 that invites the person to repeat it.
    const qstash = qstashClientFromEnv();
    const sender = apnsSender();
    const outcome = await leaveSquad(db, { squadId, userId });
    await Promise.allSettled(
      cancelledMatchIds(outcome).map((matchId) =>
        cancelScheduledMatchReminders(db, qstash, matchId)),
    );
    await Promise.allSettled([
      ...outcome.transferred.map((entry) => notifyCurrentHostTransferred(
        db,
        sender,
        entry.matchId,
        "the previous host left the squad",
      )),
      ...outcome.cancelled.map((entry) => notifyMatchCancelled(db, sender, entry.matchId)),
    ]);
    return leaveSquadOutcomeSchema.parse(outcome);
  });
}
