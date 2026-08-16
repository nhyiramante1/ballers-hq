import { and, eq, inArray } from "drizzle-orm";
import { events, matches, type Db } from "@campus-ball/db";
import { ApiError } from "../errors";
import { recordEvent } from "../match/repository";
import { loadMatchForUpdate } from "../match/repository";
import { deriveStatus } from "../match/state";
import { qstashCallbackUrl, reminderTimes, type QStashClient, type ReminderKind } from "./client";

type Scheduled = { kind: ReminderKind; messageId: string; notBefore: string };

/**
 * The id QStash uses to refuse a duplicate of the same reminder.
 *
 * **It cannot contain a colon**, and it did. `${matchId}:${kind}` was rejected with
 * `400 {"error":"DeduplicationId cannot contain ':'"}` — every attempt to call a ball in
 * production on 2026-08-15 failed on this, and the separator was the only thing wrong.
 * Underscore, because `_` already appears in every `ReminderKind` and is plainly accepted.
 *
 * **It must stay deterministic.** That is the entire point: a create that is retried, or
 * two taps on a slow connection, must produce the same id so QStash collapses them into one
 * message. A random or time-based id would schedule a second copy of a reminder people
 * actually receive, and a duplicated reminder is the failure a squad notices.
 *
 * Nothing has ever published successfully, so there are no live ids in the old format to
 * stay compatible with. Changing the separator costs nothing today and could not be done
 * casually once reminders are in flight.
 */
export function reminderDeduplicationId(matchId: string, kind: ReminderKind): string {
  return `${matchId}_${kind}`;
}

export async function publishReminderPair(client: QStashClient, args: {
  matchId: string;
  kickoffAt: Date;
  durationMin: number;
  destination: string;
}): Promise<Scheduled[]> {
  const times = reminderTimes(args.kickoffAt, args.durationMin);
  const scheduled: Scheduled[] = [];
  try {
    for (const kind of ["reconfirm_2h", "final_20m", "attendance_close"] as const) {
      const body = JSON.stringify({ matchId: args.matchId, kind });
      const messageId = await client.publish({
        destination: args.destination,
        body,
        notBefore: times[kind],
        deduplicationId: reminderDeduplicationId(args.matchId, kind),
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
  durationMin: number;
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

export function assertCancellationAllowed(status: string): void {
  if (status === "draft") throw new ApiError("rsvp_closed", "Discard unpublished drafts instead of cancelling them");
  if (status === "live" || status === "completed" || status === "settled") {
    throw new ApiError("rsvp_closed", "This match can no longer be cancelled");
  }
}

export async function cancelMatch(db: Db, client: QStashClient | null, args: {
  matchId: string;
  hostId: string;
  now?: Date;
}): Promise<void> {
  const now = args.now ?? new Date();
  await db.transaction(async (tx) => {
    const loaded = await loadMatchForUpdate(tx, args.matchId);
    const [match] = await tx.select().from(matches).where(eq(matches.id, args.matchId));
    if (!match) throw new ApiError("not_found", "Match not found");
    if (match.hostId !== args.hostId) throw new ApiError("forbidden", "Only the host can cancel this match");
    if (match.cancelledAt) return;
    const status = deriveStatus(loaded.facts, loaded.players, loaded.roles, now);
    assertCancellationAllowed(status);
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
  const cancellationRows = await db.select({ payload: events.payload }).from(events).where(and(
    eq(events.matchId, args.matchId), eq(events.kind, "qstash.cancelled"),
  ));
  const alreadyCancelled = new Set(cancellationRows.flatMap((row) => {
    const id = scheduledMessageId(row.payload);
    return id ? [id] : [];
  }));
  const results = await cancellationResults(client.cancel, ids.filter((id) => !alreadyCancelled.has(id)));
  if (results.length === 0) return;
  await db.insert(events).values(results.map((result) => ({
    kind: result.kind,
    matchId: args.matchId,
    payload: { messageId: result.messageId },
  })));
}

export function parseReminderBody(body: string): { matchId: string; kind: ReminderKind } {
  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch {
    throw new ApiError("validation_failed", "Invalid reminder payload");
  }
  if (!value || typeof value !== "object" || !("matchId" in value) || !("kind" in value) ||
      typeof value.matchId !== "string" ||
      (value.kind !== "reconfirm_2h" && value.kind !== "final_20m" && value.kind !== "attendance_close")) {
    throw new ApiError("validation_failed", "Invalid reminder payload");
  }
  return { matchId: value.matchId, kind: value.kind };
}

export function reminderDisposition(kind: ReminderKind, status: string): "due" | "skipped" {
  if (kind === "attendance_close") {
    return status === "completed" || status === "settled" ? "due" : "skipped";
  }
  return status === "filling" || status === "locked" || status === "at_risk" ? "due" : "skipped";
}

export async function recordReminderDue(db: Db, reminder: { matchId: string; kind: ReminderKind }): Promise<"due" | "skipped"> {
  return db.transaction(async (tx) => {
    const loaded = await loadMatchForUpdate(tx, reminder.matchId);
    const status = deriveStatus(loaded.facts, loaded.players, loaded.roles, new Date());
    const disposition = reminderDisposition(reminder.kind, status);
    const dueKind = `reminder.${reminder.kind}.due`;
    const skippedKind = `reminder.${reminder.kind}.skipped`;
    const [existing] = await tx.select({ kind: events.kind }).from(events).where(and(
      eq(events.matchId, reminder.matchId), inArray(events.kind, [dueKind, skippedKind]),
    ));
    if (existing) return existing.kind === dueKind ? "due" : "skipped";
    await tx.insert(events).values({
      kind: disposition === "due" ? dueKind : skippedKind,
      matchId: reminder.matchId,
      payload: disposition === "skipped" ? { status } : null,
    });
    return disposition;
  });
}
