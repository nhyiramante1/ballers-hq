import { and, desc, eq, inArray } from "drizzle-orm";
import { events, matches, type Db } from "@campus-ball/db";
import { ApiError } from "../errors";
import { recordEvent } from "../match/repository";
import { loadMatchForUpdate } from "../match/repository";
import { confirmedCount, deriveStatus } from "../match/state";
import { ratingFollowupAt } from "../rating/followup-policy";
import { attendanceClosesAt } from "../match/attendance-window";
import { notifyMatchCancelled } from "../push/match-events";
import { bestEffortApnsSender } from "../push/runtime";
import { loadSquadMatchAuthority } from "../match/authority";
import { publishFullTimeJobs } from "./full-time";
import { OPEN_MATCH_CAP_MIN } from "@campus-ball/shared/match-rules";
import {
  ratingRevealAtForMatch,
  ratingRevealWasScheduled,
} from "../rating/service";
import {
  arrivalNudgeSchedule,
  isArrivalNudge,
  isReminderKind,
  qstashCallbackUrl,
  qstashRatingRevealUrl,
  qstashRatingReminderUrl,
  qstashRatingFollowupUrl,
  reminderTimes,
  type QStashClient,
  type ReminderKind,
} from "./client";

type Scheduled = { kind: ReminderKind; messageId: string; notBefore: string };

const FIVE_HOURS_MS = 5 * 60 * 60_000;
const TWO_HOURS_MS = 2 * 60 * 60_000;
const ONE_HOUR_MS = 60 * 60_000;
const FORTY_FIVE_MINUTES_MS = 45 * 60_000;
const TWENTY_MINUTES_MS = 20 * 60_000;

/**
 * The unanswered asks that still make sense at the instant a match is called.
 *
 * A normal call keeps the settled five-hour and two-hour schedule. A late call reuses the
 * otherwise-unscheduled `no_answer_5h` identity for one deterministic catch-up ask: 45 minutes
 * after the call when that is still before the two-hour ask, or one hour before kickoff when the
 * two-hour ask is already past. Candidates within twenty minutes of another ask are collapsed to
 * the earlier one. This preserves one id per kind while avoiding a burst of near-identical pushes.
 */
export function unansweredReminderSchedule(
  kickoffAt: Date,
  calledAt: Date,
): Array<{ kind: Extract<ReminderKind, "no_answer_5h" | "no_answer_short_2h">; at: Date }> {
  const kickoff = kickoffAt.getTime();
  const called = calledAt.getTime();
  const fiveHours = kickoff - FIVE_HOURS_MS;
  const twoHours = kickoff - TWO_HOURS_MS;
  if (called <= fiveHours) {
    return [
      { kind: "no_answer_5h", at: new Date(fiveHours) },
      { kind: "no_answer_short_2h", at: new Date(twoHours) },
    ];
  }

  const standard = twoHours >= called
    ? [{ kind: "no_answer_short_2h" as const, at: new Date(twoHours) }]
    : [];
  const lateCandidates = [called + FORTY_FIVE_MINUTES_MS, kickoff - ONE_HOUR_MS]
    .filter((at) => at >= called && at <= kickoff - TWENTY_MINUTES_MS)
    .filter((at) => standard.length === 0 || at < twoHours)
    .sort((a, b) => a - b);
  const chosen = lateCandidates.find((at) =>
    standard.every((entry) => Math.abs(entry.at.getTime() - at) >= TWENTY_MINUTES_MS));
  return [
    ...(chosen === undefined ? [] : [{ kind: "no_answer_5h" as const, at: new Date(chosen) }]),
    ...standard,
  ].sort((a, b) => a.at.getTime() - b.at.getTime());
}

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

export async function publishReminderPair(client: Pick<QStashClient, "publish" | "cancel">, args: {
  matchId: string;
  kickoffAt: Date;
  durationMin: number;
  destination: string;
  deduplicationSuffix?: string;
  now?: Date;
}): Promise<Scheduled[]> {
  const now = args.now ?? new Date();
  const times = reminderTimes(args.kickoffAt, args.durationMin);
  const schedule: Array<{ kind: ReminderKind; at: Date }> = [
    ...unansweredReminderSchedule(args.kickoffAt, now),
    { kind: "reconfirm_2h", at: times.reconfirm_2h },
    { kind: "final_20m", at: times.final_20m },
    // #273. Six messages rather than one, spread the same way the unanswered family is: each
    // has its own kind, so each gets its own deduplication id and QStash cannot collapse the
    // series into a single push.
    ...arrivalNudgeSchedule(args.kickoffAt),
    { kind: "attendance_close", at: times.attendance_close },
  ];
  const scheduled: Scheduled[] = [];
  try {
    for (const { kind, at } of schedule) {
      const scheduledFor = at.toISOString();
      const body = JSON.stringify({ matchId: args.matchId, kind, scheduledFor });
      const messageId = await client.publish({
        destination: args.destination,
        body,
        notBefore: at,
        deduplicationId: reminderDeduplicationId(args.matchId, kind) + (args.deduplicationSuffix ? `_${args.deduplicationSuffix}` : ""),
      });
      scheduled.push({ kind, messageId, notBefore: scheduledFor });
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
  deduplicationSuffix?: string;
  now?: Date;
}): Promise<void> {
  const scheduled: Array<{ kind: string; messageId: string; notBefore: string }> =
    await publishReminderPair(client, { ...args, destination: qstashCallbackUrl() });
  try {
    const fullTime = args.durationMin === OPEN_MATCH_CAP_MIN ? await publishFullTimeJobs(client, args) : [];
    scheduled.push(...fullTime);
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

export function ratingRevealDeduplicationId(matchId: string): string {
  return `${matchId}_ratings_reveal`;
}

/**
 * Registers the delayed reveal after attendance closes, when the rating-window target is safely
 * inside QStash's seven-day delay limit. The deterministic id makes webhook retries harmless.
 */
export async function scheduleRatingReveal(
  db: Db,
  client: Pick<QStashClient, "publish">,
  matchId: string,
): Promise<"scheduled" | "already_scheduled" | "not_configured"> {
  if (await ratingRevealWasScheduled(db, matchId)) {
    await scheduleRatingReminder(db, client, matchId);
    await scheduleRatingFollowup(db, client, matchId);
    return "already_scheduled";
  }
  const revealAt = await ratingRevealAtForMatch(db, matchId);
  if (!revealAt) return "not_configured";
  const messageId = await client.publish({
    destination: qstashRatingRevealUrl(),
    body: JSON.stringify({ matchId }),
    notBefore: revealAt,
    deduplicationId: ratingRevealDeduplicationId(matchId),
  });
  await db.insert(events).values({
    kind: "qstash.rating_reveal.scheduled",
    matchId,
    payload: { messageId, notBefore: revealAt.toISOString() },
  });
  // Register the mandatory cap first. A retry can recover a failed reminder independently.
  await scheduleRatingReminder(db, client, matchId);
  await scheduleRatingFollowup(db, client, matchId);
  return "scheduled";
}

export async function scheduleRatingReminder(
  db: Db, client: Pick<QStashClient, "publish">, matchId: string, now = new Date(),
): Promise<"scheduled" | "skipped" | "already_scheduled"> {
  return db.transaction(async (tx) => {
    const [match] = await tx.select().from(matches).where(eq(matches.id, matchId)).for("update");
    if (!match?.ratingsRevealAt || match.ratingsRevealedAt || match.cancelledAt) return "skipped";
    const at = new Date(match.ratingsRevealAt.getTime() - 4 * 60 * 60_000);
    if (at <= now) return "skipped";
    const [existing] = await tx.select({ id: events.id }).from(events).where(and(
      eq(events.matchId, matchId), eq(events.kind, "qstash.rating_reminder.scheduled"),
    ));
    if (existing) return "already_scheduled";
    const messageId = await client.publish({ destination: qstashRatingReminderUrl(),
      body: JSON.stringify({ matchId }), notBefore: at, deduplicationId: `${matchId}_rating_reminder`,
    });
    await tx.insert(events).values({ matchId, kind: "qstash.rating_reminder.scheduled",
      payload: { messageId, notBefore: at.toISOString() } });
    return "scheduled";
  });
}

/** Initial attendance-close scheduling also recognizes jobs registered by a clock/window edit. */
export async function scheduleRatingFollowup(
  db: Db, client: Pick<QStashClient, "publish">, matchId: string, now = new Date(),
): Promise<"scheduled" | "skipped" | "already_scheduled"> {
  return db.transaction(async tx => {
    const [match] = await tx.select().from(matches).where(eq(matches.id, matchId)).for("update");
    if (!match?.ratingsRevealAt || match.ratingsRevealedAt || match.cancelledAt || match.status === "cancelled") return "skipped";
    const at = ratingFollowupAt(await attendanceClosesAt(tx, match), match.ratingsRevealAt);
    // No catch-up burst for already closed matches at deployment.
    if (!at || at <= now) return "skipped";
    const rows = await tx.select().from(events).where(and(eq(events.matchId, matchId),
      inArray(events.kind, ["qstash.rating_followup.scheduled", "qstash.cancelled"])));
    const cancelled = new Set(rows.filter(row => row.kind === "qstash.cancelled").flatMap(row => {
      const payload = row.payload as { messageId?: string } | null;
      return payload?.messageId ? [payload.messageId] : [];
    }));
    if (rows.some(row => {
      const payload = row.payload as { messageId?: string; notBefore?: string } | null;
      return row.kind === "qstash.rating_followup.scheduled" && payload?.messageId &&
        !cancelled.has(payload.messageId) && payload.notBefore === at.toISOString();
    })) return "already_scheduled";
    // QStash remembers cancelled deduplication ids. Advance only after durable cancellation,
    // so the same-time replacement is live while a lost-response retry keeps the same id.
    const messageId = await client.publish({ destination: qstashRatingFollowupUrl(), body: JSON.stringify({ matchId }),
      notBefore: at, deduplicationId: `${matchId}_rating_followup_${at.getTime()}${cancelled.size ? `_retry_${cancelled.size}` : ""}` });
    await tx.insert(events).values({ matchId, kind: "qstash.rating_followup.scheduled",
      payload: { kind: "rating_followup", messageId, notBefore: at.toISOString() } });
    return "scheduled";
  });
}

export function parseRatingRevealBody(body: string): { matchId: string } {
  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch {
    throw new ApiError("validation_failed", "Invalid rating reveal payload");
  }
  if (!value || typeof value !== "object" || !("matchId" in value) ||
      typeof value.matchId !== "string") {
    throw new ApiError("validation_failed", "Invalid rating reveal payload");
  }
  return { matchId: value.matchId };
}

/**
 * The cron the demo reseed runs on.
 *
 * **Daily, not weekly, and the reason is recovery.** `rollDemoMatchForward` is idempotent —
 * `nextDemoKickoff` names the same upcoming Saturday every day and only advances once
 * Saturday 4pm has passed — so six of seven runs change nothing. That buys six chances to
 * recover from a delivery QStash could not make before anybody sees a dead button, where a
 * weekly cron would leave the landing page's primary call to action missing for a week on
 * a single failure. This whole change exists because that button was missing for twenty
 * hours and nothing noticed.
 *
 * 18:00 local is after the demo's own 16:00 kickoff and its 90 minutes have finished, so
 * the roll never yanks the match out from under somebody looking at it. The remaining dead
 * window is 16:00–17:30 on a Saturday, when the demo match is genuinely in progress and
 * `LANDING_STATUSES` excludes `live` by design.
 *
 * The timezone lives inside the expression as a `CRON_TZ=` prefix — that is QStash's
 * documented mechanism and there is no timezone header. Detroit, matching the squad's zone,
 * so the schedule tracks the demo's own wall-clock kickoff across DST rather than drifting
 * an hour away from it twice a year.
 */
export const DEMO_RESEED_CRON = "CRON_TZ=America/Detroit 0 18 * * *";

/**
 * Registers the demo reseed schedule, or leaves the existing one alone.
 *
 * Idempotent by *lookup* rather than by a deduplication id, because the schedules API has
 * no equivalent of `Upstash-Deduplication-Id` — so registering twice would genuinely
 * produce two schedules, and the demo match would be rolled forward twice a day by two
 * jobs nobody remembers creating. Matched on destination, since that is what identifies
 * the job; a cron change is reported rather than silently applied, so the difference is a
 * decision somebody makes instead of one that happens.
 */
export async function ensureDemoReseedSchedule(
  client: Pick<QStashClient, "createSchedule" | "listSchedules">,
  destination: string,
  cron: string = DEMO_RESEED_CRON,
): Promise<
  | { state: "created"; scheduleId: string }
  | { state: "exists"; scheduleId: string }
  | { state: "cron_differs"; scheduleId: string; existingCron: string }
> {
  const existing = (await client.listSchedules()).find(
    (schedule) => schedule.destination === destination,
  );
  if (existing) {
    return existing.cron === cron
      ? { state: "exists", scheduleId: existing.scheduleId }
      : { state: "cron_differs", scheduleId: existing.scheduleId, existingCron: existing.cron };
  }
  const scheduleId = await client.createSchedule({
    destination,
    cron,
    // QStash posts a body; nothing reads this one. Named so it is identifiable in the
    // QStash console rather than being an anonymous `{}`.
    body: JSON.stringify({ job: "demo_match_reseed" }),
  });
  return { state: "created", scheduleId };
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

/**
 * Cancel every scheduled message for one match after its durable cancellation commits.
 *
 * Shared by direct host cancellation, squad departure, and account deletion. Keeping the
 * event lookup and idempotency here prevents those lifecycle paths from each growing a
 * subtly different definition of "all reminders". Network failures are recorded as
 * `qstash.cancel_failed`; callers still guard database failures because the match is already
 * cancelled and must not be reported as though the durable action failed.
 */
export async function cancelScheduledMatchReminders(
  db: Db,
  client: QStashClient | null,
  matchId: string,
): Promise<void> {
  if (!client) return;
  await db.transaction(async (tx) => {
    // Serialize cleanup on the same match row every write path already uses. QStash delete
    // is idempotent, but duplicate `qstash.cancelled` events would make the durable log lie
    // about how many attempts occurred. The remote call stays inside this short terminal-state
    // transaction so a concurrent retry cannot observe the gap between lookup and outcome.
    const [match] = await tx.select({ id: matches.id }).from(matches)
      .where(eq(matches.id, matchId))
      .for("update");
    if (!match) return;

    const rows = await tx.select({ payload: events.payload }).from(events).where(and(
      eq(events.matchId, matchId), eq(events.kind, "qstash.scheduled"),
    ));
    const ids = [...new Set(rows.flatMap((row) => {
      const id = scheduledMessageId(row.payload);
      return id ? [id] : [];
    }))];
    const cancellationRows = await tx.select({ payload: events.payload }).from(events).where(and(
      eq(events.matchId, matchId), eq(events.kind, "qstash.cancelled"),
    ));
    const alreadyCancelled = new Set(cancellationRows.flatMap((row) => {
      const id = scheduledMessageId(row.payload);
      return id ? [id] : [];
    }));
    const results = await cancellationResults(
      client.cancel,
      ids.filter((id) => !alreadyCancelled.has(id)),
    );
    if (results.length === 0) return;
    await tx.insert(events).values(results.map((result) => ({
      kind: result.kind,
      matchId,
      payload: { messageId: result.messageId },
    })));
  });
}

export async function cancelMatch(db: Db, client: QStashClient | null, args: {
  matchId: string;
  hostId: string;
  actingSquadId?: string;
  now?: Date;
}): Promise<void> {
  const now = args.now ?? new Date();
  const actingSquadId = await db.transaction(async (tx) => {
    const loaded = await loadMatchForUpdate(tx, args.matchId);
    const [match] = await tx.select().from(matches).where(eq(matches.id, args.matchId));
    if (!match) throw new ApiError("not_found", "Match not found");
    const authority = await loadSquadMatchAuthority(tx, match, args.hostId, now);
    if (!authority.canManageMatch) {
      throw new ApiError("forbidden", "Only a match controller can cancel this match");
    }
    if (match.cancelledAt) return undefined;
    const controlledSideIds = [
      ...(authority.controlsHome ? [match.squadId] : []),
      ...(authority.controlsAway && match.awaySquadAcceptedAt !== null && match.awaySquadId
        ? [match.awaySquadId]
        : []),
    ];
    if (args.actingSquadId !== undefined &&
      (!controlledSideIds.includes(args.actingSquadId) || authority.isOrganizer)) {
      throw new ApiError("forbidden", "You cannot cancel for that squad");
    }
    if (args.actingSquadId === undefined && controlledSideIds.length > 1) {
      throw new ApiError("validation_failed", "Choose which squad is withdrawing");
    }
    const representedSquadId = args.actingSquadId ?? controlledSideIds[0];
    if (!representedSquadId && !authority.isOrganizer) {
      throw new ApiError("forbidden", "Only a match controller can cancel this match");
    }
    const status = deriveStatus(loaded.facts, loaded.players, loaded.roles, now);
    if (!(authority.isOrganizer && status === "draft")) assertCancellationAllowed(status);
    await tx.update(matches).set({ status: "cancelled", cancelledAt: now, updatedAt: now })
      .where(eq(matches.id, args.matchId));
    await recordEvent(tx, {
      kind: "match.cancelled",
      matchId: args.matchId,
      userId: args.hostId,
      payload: { actingSquadId: representedSquadId ?? null },
    });
    return representedSquadId;
  });
  // The cancellation is committed. Cleanup is best effort from this point: reporting a 500
  // would invite the host to retry a match that is already off.
  await cancelScheduledMatchReminders(db, client, args.matchId).catch(() => undefined);
  if (actingSquadId !== undefined) {
    await notifyMatchCancelled(db, bestEffortApnsSender(), args.matchId, actingSquadId ?? undefined);
  }
}

export type ReminderDelivery = {
  matchId: string;
  kind: ReminderKind;
  /** Missing only on jobs published before N3 added schedule identity. */
  scheduledFor?: string;
};

export function parseReminderBody(body: string): ReminderDelivery {
  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch {
    throw new ApiError("validation_failed", "Invalid reminder payload");
  }
  // #273. Checked against `REMINDER_KINDS` rather than a literal list. The list version was
  // already six names out of a possible six, so it looked complete and was only correct by
  // coincidence: every kind added after it would arrive here from QStash and be refused as an
  // invalid payload, which is a reminder that is scheduled, delivered and then thrown away.
  if (!value || typeof value !== "object" || !("matchId" in value) || !("kind" in value) ||
      typeof value.matchId !== "string" || !isReminderKind(value.kind)) {
    throw new ApiError("validation_failed", "Invalid reminder payload");
  }
  const scheduledFor = "scheduledFor" in value ? value.scheduledFor : undefined;
  if (scheduledFor !== undefined &&
      (typeof scheduledFor !== "string" || Number.isNaN(Date.parse(scheduledFor)))) {
    throw new ApiError("validation_failed", "Invalid reminder payload");
  }
  return {
    matchId: value.matchId,
    kind: value.kind,
    ...(typeof scheduledFor === "string"
      ? { scheduledFor: new Date(scheduledFor).toISOString() }
      : {}),
  };
}

export function reminderDisposition(kind: ReminderKind, status: string): "due" | "skipped" {
  if (kind === "attendance_close") {
    return status === "completed" || status === "settled" ? "due" : "skipped";
  }
  // #273. Every nudge in the arrival series is due only while the match is actually live:
  // before kickoff there is nobody to chase, and once it is completed or cancelled the
  // question is moot. Generalised from the single `checkin_nudge` so adding a nudge to the
  // series does not silently inherit the default clause below, which fires while `filling`.
  if (isArrivalNudge(kind)) return status === "live" ? "due" : "skipped";
  if (kind === "no_answer_short_2h") {
    return status === "filling" || status === "at_risk" ? "due" : "skipped";
  }
  return status === "filling" || status === "locked" || status === "at_risk" ? "due" : "skipped";
}

/**
 * Records that a reminder fired, and says whether this is the *first* time.
 *
 * **`duplicate` exists because QStash retries and we ask it to.** Reminders publish with
 * `Upstash-Retries: 3`, so a webhook that times out or 500s is delivered again with the same
 * body. This function used to answer `"due"` for both a first delivery and every retry —
 * the caller could not tell them apart, and the two mean opposite things to anything with a
 * side effect on the end of them.
 *
 * It has been survivable so far only by luck of who was listening. `adjudicateNoShows` is
 * itself idempotent — it looks for an existing `attendance.close.adjudicated` event inside
 * its own transaction and returns the earlier result — so a retry re-ran it harmlessly.
 * **A push sender has no such guard**, and CB-14 part 2 attaches one here. Sending on `due`
 * without this split would deliver "your ball is in 2 hours" up to four times to every
 * confirmed player, which is the failure that makes people turn notifications off.
 *
 * The event row is the source of truth rather than a flag, and it is read and written inside
 * one transaction with the match locked, so two simultaneous deliveries cannot both find no
 * event and both insert one.
 */
export type ReminderClaim = {
  disposition: "due" | "duplicate" | "skipped";
  status: string;
  confirmed: number;
  minPlayers: number;
  reason?: "stale_schedule" | "status";
};

function payloadScheduledFor(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object" || !("scheduledFor" in payload) ||
      typeof payload.scheduledFor !== "string") return undefined;
  return Number.isNaN(Date.parse(payload.scheduledFor))
    ? undefined
    : new Date(payload.scheduledFor).toISOString();
}

function isSameReminderSchedule(payload: unknown, scheduledFor: string | undefined): boolean {
  return payloadScheduledFor(payload) === scheduledFor;
}

function scheduledEvent(payload: unknown): { kind?: string; notBefore?: string } {
  if (!payload || typeof payload !== "object") return {};
  const value = payload as { kind?: unknown; notBefore?: unknown };
  return {
    ...(typeof value.kind === "string" ? { kind: value.kind } : {}),
    ...(typeof value.notBefore === "string" && !Number.isNaN(Date.parse(value.notBefore))
      ? { notBefore: new Date(value.notBefore).toISOString() }
      : {}),
  };
}

export async function recordReminderDue(db: Db, reminder: ReminderDelivery): Promise<ReminderClaim> {
  return db.transaction(async (tx) => {
    const loaded = await loadMatchForUpdate(tx, reminder.matchId);
    const sourceMatch = loaded.match;
    if (!sourceMatch) throw new ApiError("not_found", "Match not found");
    const status = deriveStatus(loaded.facts, loaded.players, loaded.roles, new Date());
    const confirmed = confirmedCount(loaded.players);
    const scheduledRows = reminder.kind === "no_answer_5h" || reminder.kind === "no_answer_short_2h"
      ? await tx.select({ payload: events.payload }).from(events).where(and(
          eq(events.matchId, reminder.matchId), eq(events.kind, "qstash.scheduled"),
        )).orderBy(desc(events.createdAt), desc(events.id))
      : [];
    const persistedSchedule = scheduledRows.map((row) => scheduledEvent(row.payload))
      .find((entry) => entry.kind === reminder.kind)?.notBefore;
    const attendanceClose = reminder.kind === "attendance_close"
      ? await attendanceClosesAt(tx, { id: reminder.matchId, ...loaded.facts }) : null;
    const expectedFor = attendanceClose?.toISOString() ?? (reminder.kind === "no_answer_5h" || reminder.kind === "no_answer_short_2h"
      ? persistedSchedule ?? unansweredReminderSchedule(loaded.facts.kickoffAt, sourceMatch.createdAt)
          .find((entry) => entry.kind === reminder.kind)?.at.toISOString()
      : reminderTimes(loaded.facts.kickoffAt, loaded.facts.durationMin)[reminder.kind].toISOString());
    const staleSchedule = reminder.scheduledFor !== undefined && reminder.scheduledFor !== expectedFor;
    if (!staleSchedule && attendanceClose && reminderDisposition(reminder.kind, status) === "due" &&
        new Date() < attendanceClose) {
      throw new ApiError("rsvp_closed", "Attendance cannot close before the check-in window ends");
    }
    const disposition = staleSchedule ? "skipped" : reminderDisposition(reminder.kind, status);
    const dueKind = `reminder.${reminder.kind}.due`;
    const skippedKind = `reminder.${reminder.kind}.skipped`;
    const rows = await tx.select({ kind: events.kind, payload: events.payload }).from(events).where(and(
      eq(events.matchId, reminder.matchId), inArray(events.kind, [dueKind, skippedKind]),
    ));
    const existing = rows.find((row) => isSameReminderSchedule(row.payload, reminder.scheduledFor));
    // A repeat of something already recorded due is a retry, not a second occasion. A repeat
    // of a skip stays `skipped`, which already means "do nothing".
    if (existing) {
      return {
        disposition: existing.kind === dueKind ? "duplicate" : "skipped",
        status,
        confirmed,
        minPlayers: loaded.facts.minPlayers,
      };
    }
    const reason = staleSchedule ? "stale_schedule" as const : "status" as const;
    await tx.insert(events).values({
      kind: disposition === "due" ? dueKind : skippedKind,
      matchId: reminder.matchId,
      payload: {
        status,
        confirmed,
        minPlayers: loaded.facts.minPlayers,
        ...(reminder.scheduledFor ? { scheduledFor: reminder.scheduledFor } : {}),
        ...(disposition === "skipped" ? { reason } : {}),
      },
    });
    return {
      disposition,
      status,
      confirmed,
      minPlayers: loaded.facts.minPlayers,
      ...(disposition === "skipped" ? { reason } : {}),
    };
  });
}
