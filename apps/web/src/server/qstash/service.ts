import { and, eq } from "drizzle-orm";
import { events, matches, type Db } from "@campus-ball/db";
import { ApiError } from "../errors";
import { recordEvent } from "../match/repository";
import { loadMatchForUpdate } from "../match/repository";
import { qstashCallbackUrl, reminderTimes, type QStashClient, type ReminderKind } from "./client";

type Scheduled = { kind: ReminderKind; messageId: string; notBefore: string };

export async function publishReminderPair(client: QStashClient, args: {
  matchId: string;
  kickoffAt: Date;
  destination: string;
}): Promise<Scheduled[]> {
  const times = reminderTimes(args.kickoffAt);
  const scheduled: Scheduled[] = [];
  try {
    for (const kind of ["reconfirm_2h", "final_20m"] as const) {
      const body = JSON.stringify({ matchId: args.matchId, kind });
      const messageId = await client.publish({
        destination: args.destination,
        body,
        notBefore: times[kind],
        deduplicationId: `${args.matchId}:${kind}`,
      });
      scheduled.push({ kind, messageId, notBefore: times[kind].toISOString() });
    }
    return scheduled;
  } catch (error) {
    await Promise.allSettled(scheduled.map((message) => client.cancel(message.messageId)));
    throw error;
  }
}

export async function scheduleMatchReminders(db: Db, client: QStashClient, args: {
  matchId: string;
  kickoffAt: Date;
}): Promise<void> {
  const scheduled = await publishReminderPair(client, { ...args, destination: qstashCallbackUrl() });
  try {
    await db.insert(events).values(scheduled.map((message) => ({
      kind: "qstash.scheduled",
      matchId: args.matchId,
      payload: message,
    })));
  } catch (error) {
    await Promise.allSettled(scheduled.map((message) => client.cancel(message.messageId)));
    throw error;
  }
}

function scheduledMessageId(payload: unknown): string | null {
  if (!payload || typeof payload !== "object" || !("messageId" in payload)) return null;
  return typeof payload.messageId === "string" ? payload.messageId : null;
}

export async function cancellationResults(
  cancel: QStashClient["cancel"],
  messageIds: string[],
): Promise<{ kind: "qstash.cancelled" | "qstash.cancel_failed"; messageId: string }[]> {
  if (messageIds.length === 0) return [];
  const outcomes = await Promise.allSettled(messageIds.map((id) => cancel(id)));
  return outcomes.map((outcome, index) => ({
    kind: outcome.status === "fulfilled" ? "qstash.cancelled" : "qstash.cancel_failed",
    messageId: messageIds[index] ?? "unknown",
  }));
}

export async function cancelMatch(db: Db, client: QStashClient | null, args: {
  matchId: string;
  hostId: string;
  now?: Date;
}): Promise<void> {
  const now = args.now ?? new Date();
  await db.transaction(async (tx) => {
    await loadMatchForUpdate(tx, args.matchId);
    const [match] = await tx.select().from(matches).where(eq(matches.id, args.matchId));
    if (!match) throw new ApiError("not_found", "Match not found");
    if (match.hostId !== args.hostId) throw new ApiError("forbidden", "Only the host can cancel this match");
    if (match.cancelledAt) return;
    await tx.update(matches).set({ status: "cancelled", cancelledAt: now, updatedAt: now })
      .where(eq(matches.id, args.matchId));
    await recordEvent(tx, { kind: "match.cancelled", matchId: args.matchId, userId: args.hostId });
  });
  if (!client) return;
  const rows = await db.select({ payload: events.payload }).from(events).where(and(
    eq(events.matchId, args.matchId), eq(events.kind, "qstash.scheduled"),
  ));
  const ids = rows.flatMap((row) => {
    const id = scheduledMessageId(row.payload);
    return id ? [id] : [];
  });
  const results = await cancellationResults(client.cancel, ids);
  if (results.length === 0) return;
  await db.insert(events).values(results.map((result) => ({
    kind: result.kind,
    matchId: args.matchId,
    payload: { messageId: result.messageId },
  })));
}

export function parseReminderBody(body: string): { matchId: string; kind: ReminderKind } {
  const value: unknown = JSON.parse(body);
  if (!value || typeof value !== "object" || !("matchId" in value) || !("kind" in value) ||
      typeof value.matchId !== "string" ||
      (value.kind !== "reconfirm_2h" && value.kind !== "final_20m")) {
    throw new ApiError("validation_failed", "Invalid reminder payload");
  }
  return { matchId: value.matchId, kind: value.kind };
}

export function reminderDisposition(cancelledAt: Date | null): "due" | "skipped" {
  return cancelledAt === null ? "due" : "skipped";
}

export async function recordReminderDue(db: Db, reminder: { matchId: string; kind: ReminderKind }): Promise<"due" | "skipped"> {
  const [match] = await db.select({ cancelledAt: matches.cancelledAt }).from(matches)
    .where(eq(matches.id, reminder.matchId));
  if (!match) throw new ApiError("not_found", "Match not found");
  const disposition = reminderDisposition(match.cancelledAt);
  await db.insert(events).values({
    kind: disposition === "skipped" ? "reminder.skipped_cancelled" : `reminder.${reminder.kind}.due`,
    matchId: reminder.matchId,
  });
  return disposition;
}
