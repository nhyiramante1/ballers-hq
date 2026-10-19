import { and, eq, inArray, isNull, lte, or } from "drizzle-orm";
import {
  events, matchPlayers, matches, profiles, pushTokens, squadMembers, squads, userBlocks,
  venues, type Db,
} from "@campus-ball/db";
import { LOCALE } from "@campus-ball/shared/config";
import { countsAsConfirmed } from "@campus-ball/shared/match-rules";
import {
  MATCH_CHECK_IN_NOTIFICATION_CATEGORY,
  arrivalNudgeBody,
  arrivalNudgeMinutes,
  isArrivalNudge,
  type ArrivalNudgeKind,
  type ReminderKind,
} from "@campus-ball/shared/reminders";
import type { ApnsSender, PushNotification } from "./apns";
import { eligibleNotificationUserIds } from "./transactional";

/**
 * Turning a due reminder into notifications on real lock screens — CB-14 part 3.
 *
 * The scheduler, the disposition and the transport all existed before this; nothing joined
 * them, so every reminder this product has ever fired wrote an event row and reached nobody.
 */

/**
 * What each reminder says, or `null` for the one that says nothing.
 *
 * **`attendance_close` deliberately sends no push.** It is the job that marks people absent,
 * and the only copy worth sending would name that outcome to the person it happened to —
 * which is a product decision the owner has not made, and the wrong guess is a notification
 * telling somebody they were a no-show when a vouch is about to correct it. The row it
 * writes and the screen CV-35 built are the surface for that today; a push here needs a
 * decision first.
 */
type MatchFacts = {
  slug: string;
  venueName: string;
  kickoffAt: Date;
  timezone: string;
  squadName?: string;
  needed?: number;
  /**
   * Confirmed players who have actually turned up — #273. Optional for the same reason
   * `needed` is: only the arrival nudges read it, and every other kind would have to invent a
   * value. Zero is a truthful answer ("nobody is here yet"), so the `?? 0` fallback below is
   * not papering over a missing load.
   */
  arrived?: number;
};
export type ReminderMatchState = "filling" | "locked" | "at_risk" | "live";

export function isReminderMatchState(status: string): status is ReminderMatchState {
  return status === "filling" || status === "locked" || status === "at_risk" || status === "live";
}

function kickoffTime(match: MatchFacts): string {
  return new Intl.DateTimeFormat(LOCALE, {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    // A push says "kick-off at 4:00 PM". In the wrong zone that is a lie delivered to a lock
    // screen, which is worse than the same error inside the app -- nobody opens it to check.
    timeZone: match.timezone,
  }).format(match.kickoffAt);
}

/**
 * **Whether this player is already at the pitch, by either of the two ways that can be true.**
 *
 * Checking in writes `checked_in_at`. **Being vouched for does not** — it writes
 * `attendance = 'present'` and leaves the timestamp null, which is exactly the gap #273 was
 * filed against: the nudge filter tested the timestamp, so a player the squad had vouched for
 * kept being asked where they were, by name, every ten minutes.
 *
 * `late` counts as arrived too. It is the attendance value for somebody who turned up after
 * kickoff, so a player marked late is the *most* likely to still be receiving these.
 *
 * Shared with the arrived count below so the push's "{N} are already here" and its recipient
 * list can never disagree about what "here" means. Codex Third's #271 is changing vouch to
 * record an arrival time; when that lands, the `checkedInAt` half of this becomes sufficient
 * and the `attendance` half becomes belt-and-braces rather than load-bearing — it should stay
 * either way, because a historical vouch written before that change still has a null timestamp.
 */
function hasArrived(player: { checkedInAt: Date | null; attendance: string }): boolean {
  return player.checkedInAt !== null ||
    player.attendance === "present" || player.attendance === "late";
}

/**
 * How many confirmed players are actually at the pitch.
 *
 * **Counted through `hasArrived`, not through a `where` clause**, which is the whole point: a SQL
 * predicate here would be a second definition of "arrived" and the first time the two disagreed
 * the push would announce a number its own recipient list contradicts — telling six people that
 * seven are here while chasing one of the seven.
 *
 * Guests and host-added rows are included when they have arrived. They are on the pitch, and the
 * sentence is about how many people are waiting, not how many accounts are.
 */
async function arrivedCount(db: Db, matchId: string): Promise<number> {
  const roster = await db
    .select({
      rsvp: matchPlayers.rsvp,
      isVerified: matchPlayers.isVerified,
      checkedInAt: matchPlayers.checkedInAt,
      attendance: matchPlayers.attendance,
    })
    .from(matchPlayers)
    .where(eq(matchPlayers.matchId, matchId));
  return roster.filter((player) => countsAsConfirmed(player) && hasArrived(player)).length;
}

/**
 * One nudge in the arrival series.
 *
 * **The title carries the elapsed time and the body carries the question**, so six pushes in
 * forty minutes do not stack up on a lock screen as six identical-looking rows. The minutes come
 * from the kind's scheduled offset rather than from `now`: QStash promises not-before, not
 * punctuality, and a message delayed by a retry must not announce a lateness that contradicts
 * its own schedule.
 */
function arrivalNudgePush(kind: ArrivalNudgeKind, match: MatchFacts): PushNotification {
  const minutes = arrivalNudgeMinutes(kind);
  return {
    title: `Kicked off ${minutes} min ago`,
    body: arrivalNudgeBody(kind, {
      waiting: match.arrived ?? 0,
      minutes,
      venueName: match.venueName,
    }),
    slug: match.slug,
    categoryIdentifier: MATCH_CHECK_IN_NOTIFICATION_CATEGORY,
  };
}

/**
 * One declaration of which reminders carry a push and what each says.
 *
 * **A `Record` over the whole vocabulary, so a kind added later is a compile error here**
 * rather than silently joining the no-push set. `sendsPush` and `reminderNotification` both
 * read it, which is what stops the route's "should I resolve a sender" question from drifting
 * from the sender's "is there anything to say" answer — CN-16's lesson, applied before there
 * are two copies rather than after.
 */
const PUSH_COPY: Record<ReminderKind, ((match: MatchFacts, state: ReminderMatchState) => PushNotification) | null> = {
  no_answer_5h: (match, state) => state === "locked" ? ({
    title: `Ball is on at ${match.venueName}, ${kickoffTime(match)}`,
    body: "You haven't answered yet. In?",
    slug: match.slug,
  }) : ({
    title: `${match.squadName} needs ${match.needed} more`,
    body: `${match.venueName} at ${kickoffTime(match)}. Are you in?`,
    slug: match.slug,
  }),
  no_answer_short_2h: (match) => ({
    title: `${match.squadName} still needs ${match.needed} more`,
    body: `${match.venueName} at ${kickoffTime(match)}. Are you in?`,
    slug: match.slug,
  }),
  reconfirm_2h: (match, state) => ({
    title: state === "locked"
      ? "Ball is on in 2 hours"
      : state === "at_risk"
        ? "Ball is at risk"
        : "Ball is still filling",
    body: state === "locked"
      ? `${match.venueName} at ${kickoffTime(match)}. Still in?`
      : state === "at_risk"
        ? `${match.venueName} at ${kickoffTime(match)}. It has dropped below the line—check the match before heading out.`
        : `${match.venueName} at ${kickoffTime(match)}. It has not locked yet—check the match before heading out.`,
    slug: match.slug,
  }),
  final_20m: (match, state) => ({
    title: state === "locked"
      ? "Kickoff in 20 minutes"
      : state === "at_risk"
        ? "Ball is still at risk"
        : "Ball has not locked yet",
    body: state === "locked"
      ? `${match.venueName} at ${kickoffTime(match)}. Check in when you get there.`
      : state === "at_risk"
        ? `${match.venueName} at ${kickoffTime(match)}. It is no longer confirmed—check the match, then check in when you arrive.`
        : `${match.venueName} at ${kickoffTime(match)}. Check the match, then check in when you arrive.`,
    slug: match.slug,
    categoryIdentifier: MATCH_CHECK_IN_NOTIFICATION_CATEGORY,
  }),
  /**
   * **The six arrival nudges, written out one per line — #273.**
   *
   * Spelled individually rather than generated into the `Record`, because the one property this
   * map exists for is that a new `ReminderKind` fails to compile here. A computed spread would
   * hand that property back: the next kind added to the series would quietly acquire copy
   * instead of stopping the build and asking what it should say.
   *
   * Each entry knows only its own kind, which is how `arrivalNudgeBody` can pick a line that
   * never repeats within a match without anything being stored per player.
   */
  checkin_nudge: (match) => arrivalNudgePush("checkin_nudge", match),
  arrival_nudge_15: (match) => arrivalNudgePush("arrival_nudge_15", match),
  arrival_nudge_20: (match) => arrivalNudgePush("arrival_nudge_20", match),
  arrival_nudge_30: (match) => arrivalNudgePush("arrival_nudge_30", match),
  arrival_nudge_40: (match) => arrivalNudgePush("arrival_nudge_40", match),
  arrival_nudge_50: (match) => arrivalNudgePush("arrival_nudge_50", match),
  attendance_close: null,
};

/**
 * Whether this reminder sends anything at all.
 *
 * **The route needs this before it writes the due marker.** An invalid APNs configuration
 * must fail *before* anything durable is recorded, or QStash's retry answers `duplicate` and
 * the fan-out is unrecoverable — but that only applies to kinds that would have sent. Making
 * `attendance_close` fail on a push misconfiguration would block adjudication, which is the
 * one durable thing that reminder exists to do.
 */
export function sendsPush(kind: ReminderKind): boolean {
  return PUSH_COPY[kind] !== null;
}

export function reminderNotification(
  kind: ReminderKind,
  match: MatchFacts,
  state: ReminderMatchState,
): PushNotification | null {
  const build = PUSH_COPY[kind];
  return build ? build(match, state) : null;
}

/**
 * The devices to reach for a match: every **confirmed** player who has registered one.
 *
 * `countsAsConfirmed` rather than a hand-written filter — CN-16 consolidated that rule, and
 * a reminder sent to a waitlisted player would tell somebody with no place that their ball
 * is in two hours. Guests without accounts have no `userId` and therefore no device, which
 * falls out of the join rather than needing a branch.
 */
export type RecipientDevice = {
  userId: string;
  token: string;
  /**
   * When this registration was last refreshed. **Carried so retirement can be a
   * compare-and-delete rather than a delete by token**, which is the difference between
   * removing a dead device and removing a live one — see `sendReminderPush`.
   */
  lastSeenAt: Date;
  /** Present only for unanswered nudges, whose below-lock copy is side-specific. */
  squadName?: string;
  needed?: number;
};

function isNoAnswerKind(kind: ReminderKind): kind is "no_answer_5h" | "no_answer_short_2h" {
  return kind === "no_answer_5h" || kind === "no_answer_short_2h";
}

/**
 * Members who have made no decision at all. The absence check is intentionally against every
 * `match_players` row rather than against RSVP values: out, conditional and waitlist are all
 * answers, and none may be turned into a second ask.
 */
export async function noAnswerReminderRecipients(
  db: Db,
  matchId: string,
  status: ReminderMatchState,
): Promise<RecipientDevice[]> {
  const [match] = await db.select({
    homeSquadId: matches.squadId,
    awaySquadId: matches.awaySquadId,
    organizerUserId: matches.organizerUserId,
    hostId: matches.hostId,
    homeAcceptedAt: matches.homeSquadAcceptedAt,
    awayAcceptedAt: matches.awaySquadAcceptedAt,
    minPlayers: matches.minPlayers,
    homeMinPlayers: matches.homeMinPlayers,
    awayMinPlayers: matches.awayMinPlayers,
  }).from(matches).where(eq(matches.id, matchId));
  if (!match) return [];

  const sideIds = [match.homeSquadId, ...(match.awaySquadId ? [match.awaySquadId] : [])];
  const sideRows = await db.select({ id: squads.id, name: squads.name })
    .from(squads).where(inArray(squads.id, sideIds));
  const sideNames = new Map(sideRows.map((side) => [side.id, side.name]));
  const roster = await db.select({
    userId: matchPlayers.userId,
    squadId: matchPlayers.squadId,
    rsvp: matchPlayers.rsvp,
    isVerified: matchPlayers.isVerified,
  }).from(matchPlayers).where(eq(matchPlayers.matchId, matchId));
  const answered = new Set(roster.flatMap((player) => player.userId ? [player.userId] : []));
  const confirmed = roster.filter(countsAsConfirmed);

  const activeSides = [
    ...((match.organizerUserId === null || match.homeAcceptedAt !== null) ? [{
      id: match.homeSquadId,
      name: sideNames.get(match.homeSquadId) ?? "Your squad",
      threshold: match.homeMinPlayers ?? match.minPlayers,
    }] : []),
    ...(match.awaySquadId !== null && match.awayAcceptedAt !== null ? [{
      id: match.awaySquadId,
      name: sideNames.get(match.awaySquadId) ?? "Your squad",
      threshold: match.awayMinPlayers ?? match.minPlayers,
    }] : []),
  ].map((side) => ({
    ...side,
    needed: Math.max(0, side.threshold - confirmed.filter((player) =>
      match.awaySquadId === null || player.squadId === side.id).length),
  })).filter((side) => status === "locked" || side.needed > 0);
  if (activeSides.length === 0) return [];

  const members = await db.select({
    userId: squadMembers.userId,
    squadId: squadMembers.squadId,
  }).from(squadMembers)
    .innerJoin(profiles, eq(profiles.userId, squadMembers.userId))
    .where(and(
      inArray(squadMembers.squadId, activeSides.map((side) => side.id)),
      eq(profiles.appMode, "playing"),
      isNull(profiles.suspendedAt),
    ));
  const byUser = new Map<string, { squadName: string; needed: number }>();
  for (const member of members) {
    if (member.userId === match.hostId || member.userId === match.organizerUserId ||
        answered.has(member.userId) || byUser.has(member.userId)) continue;
    const side = activeSides.find((candidate) => candidate.id === member.squadId);
    if (side) byUser.set(member.userId, { squadName: side.name, needed: side.needed });
  }
  const candidateIds = [...byUser.keys()];
  if (candidateIds.length === 0) return [];

  const blocks = await db.select({
    blockerId: userBlocks.blockerId,
    blockedUserId: userBlocks.blockedUserId,
  }).from(userBlocks).where(or(
    and(eq(userBlocks.blockerId, match.hostId), inArray(userBlocks.blockedUserId, candidateIds)),
    and(inArray(userBlocks.blockerId, candidateIds), eq(userBlocks.blockedUserId, match.hostId)),
  ));
  for (const block of blocks) {
    byUser.delete(block.blockerId === match.hostId ? block.blockedUserId : block.blockerId);
  }
  const eligibleIds = [...byUser.keys()];
  if (eligibleIds.length === 0) return [];

  const devices = await db.select({
    userId: pushTokens.userId,
    token: pushTokens.token,
    lastSeenAt: pushTokens.lastSeenAt,
  }).from(pushTokens).where(and(
    inArray(pushTokens.userId, eligibleIds),
    eq(pushTokens.platform, "ios"),
  ));
  return devices.flatMap((device) => {
    const side = byUser.get(device.userId);
    return side ? [{ ...device, ...side }] : [];
  });
}

export async function reminderRecipients(
  db: Db,
  matchId: string,
  kind?: ReminderKind,
): Promise<RecipientDevice[]> {
  const roster = await db
    .select({
      userId: matchPlayers.userId,
      rsvp: matchPlayers.rsvp,
      isVerified: matchPlayers.isVerified,
      checkedInAt: matchPlayers.checkedInAt,
      // #273. `attendance` is here because `checkedInAt` alone does not mean "has not arrived":
      // a vouch records `present` without a check-in time, so filtering on the timestamp kept
      // nudging people the squad had already vouched for. See `hasArrived`.
      attendance: matchPlayers.attendance,
    })
    .from(matchPlayers)
    .where(eq(matchPlayers.matchId, matchId));

  const userIds = roster
    .filter((player) => countsAsConfirmed(player) &&
      (!isArrivalNudge(kind) || !hasArrived(player)))
    .flatMap((player) => (player.userId ? [player.userId] : []));
  if (userIds.length === 0) return [];

  /**
   * **iOS only, and the filter is not cosmetic.** `push_tokens.platform` and the contract
   * both admit `android`, and the first version of this function selected only the token —
   * so an Android registration was handed to Apple's transport, refused, and then *deleted*
   * by the retirement path. A blocker Codex New raised, found by a real-database mutation.
   *
   * Android rows are left intact for their own transport rather than filtered out of the
   * table: CV-44 has just made app links work there, and FCM is the piece that is missing,
   * not the registrations.
   */
  return db
    .select({ userId: pushTokens.userId, token: pushTokens.token, lastSeenAt: pushTokens.lastSeenAt })
    .from(pushTokens)
    .where(and(
      inArray(pushTokens.userId, userIds),
      eq(pushTokens.platform, "ios"),
    ));
}

export type ReminderPushResult = {
  recipients: number;
  sent: number;
  failed: number;
  retired: number;
  outcome: "delivered" | "partial_failure" | "failed" | "zero_recipients" | "retired_only" | "skipped";
  failureReasons: Array<{ status: number; reason: string; count: number }>;
  skipReason?: "cancelled" | "match_missing";
};

function skippedResult(skipReason: "cancelled" | "match_missing"): ReminderPushResult {
  return {
    recipients: 0,
    sent: 0,
    failed: 0,
    retired: 0,
    outcome: "skipped",
    failureReasons: [],
    skipReason,
  };
}

export function failedReminderPushResult(reason = "internal_error"): ReminderPushResult {
  return {
    recipients: 0,
    sent: 0,
    failed: 1,
    retired: 0,
    outcome: "failed",
    failureReasons: [{ status: 0, reason, count: 1 }],
  };
}

function failureReasons(results: readonly { outcome: string; status: number; reason?: string }[]) {
  const grouped = new Map<string, { status: number; reason: string; count: number }>();
  for (const result of results) {
    if (result.outcome !== "failed") continue;
    const reason = result.reason ?? "unknown";
    const key = `${result.status}:${reason}`;
    const current = grouped.get(key);
    if (current) current.count += 1;
    else grouped.set(key, { status: result.status, reason, count: 1 });
  }
  return [...grouped.values()];
}

export async function recordReminderDeliveryEvent(
  db: Db,
  args: {
    matchId: string;
    kind: ReminderKind;
    status: ReminderMatchState;
    confirmed: number;
    minPlayers: number;
    scheduledFor?: string;
    result: ReminderPushResult | null;
  },
): Promise<void> {
  const payload = args.result
    ? {
        kind: args.kind,
        status: args.status,
        confirmed: args.confirmed,
        minPlayers: args.minPlayers,
        ...(args.scheduledFor ? { scheduledFor: args.scheduledFor } : {}),
        recipients: args.result.recipients,
        sent: args.result.sent,
        failed: args.result.failed,
        retired: args.result.retired,
        outcome: args.result.outcome,
        failureReasons: args.result.failureReasons,
        ...(args.result.skipReason ? { skipReason: args.result.skipReason } : {}),
      }
    : {
        kind: args.kind,
        status: args.status,
        confirmed: args.confirmed,
        minPlayers: args.minPlayers,
        ...(args.scheduledFor ? { scheduledFor: args.scheduledFor } : {}),
        recipients: 0,
        sent: 0,
        failed: 0,
        retired: 0,
        outcome: "not_configured",
        failureReasons: [],
      };
  try {
    await db.insert(events).values({
      kind: "notification.reminder.delivery",
      matchId: args.matchId,
      payload,
    });
  } catch {
    // Delivery has already happened (or deliberately not happened). Turning an audit-write
    // failure into a webhook retry would not recreate the missing row; the due marker makes
    // that retry a duplicate, and surfacing a 500 would falsely imply delivery is retryable.
    console.error("[push] Failed to record reminder delivery event", {
      matchId: args.matchId,
      kind: args.kind,
      outcome: payload.outcome,
    });
  }
}

/**
 * Sends one due reminder, and retires the tokens Apple says are dead.
 *
 * **Called only on `due`.** `duplicate` is a QStash retry of a reminder already delivered
 * and `skipped` is a match the reminder no longer applies to — both mean no send, which is
 * the binding note from part 2b's review. Enforced by the caller rather than here, and
 * asserted in this module's tests, because a sender that decides for itself whether it was
 * already called is the guard `recordReminderDue` already provides transactionally.
 *
 * **Failures are swallowed rather than thrown**, and that is the interesting decision. A
 * throw would 500 the webhook, QStash would retry, and `recordReminderDue` would answer
 * `duplicate` — so the retry sends nothing and the only effect is a failed delivery recorded
 * as an error. Worse, if some devices succeeded before the throw, a retry that *did* send
 * would double-notify them. Under-delivering to one device is a smaller failure than
 * notifying a squad twice, which is what makes people turn notifications off.
 */
export async function sendReminderPush(
  db: Db,
  args: {
    matchId: string;
    kind: ReminderKind;
    status: ReminderMatchState;
    sender: ApnsSender;
  },
): Promise<ReminderPushResult> {
  const [row] = await db
    .select({
      slug: matches.slug,
      kickoffAt: matches.kickoffAt,
      venueName: venues.name,
      cancelledAt: matches.cancelledAt,
      timezone: squads.timezone,
    })
    .from(matches)
    .innerJoin(venues, eq(venues.id, matches.venueId))
    .innerJoin(squads, eq(squads.id, matches.squadId))
    .where(eq(matches.id, args.matchId));
  if (!row) return skippedResult("match_missing");
  // Re-check the irreversible cancellation fact after the due claim. This closes the useful
  // part of the claim/send race without holding a database lock across an APNs network call.
  if (row.cancelledAt) return skippedResult("cancelled");

  /**
   * **Only the arrival nudges pay for this query.** The count is what makes "7 are already at
   * Phi Chi Field" a true sentence rather than a guess, and a wrong number on a lock screen is
   * worse than no number — but every other reminder kind would be buying a round trip it never
   * reads, so it is fetched behind the same predicate that decides whether the copy wants it.
   *
   * The person being nudged is never in this count by construction: they are receiving it
   * *because* `hasArrived` is false for them.
   */
  const arrived = isArrivalNudge(args.kind) ? await arrivedCount(db, args.matchId) : undefined;
  const notification = isNoAnswerKind(args.kind)
    ? null
    : reminderNotification(args.kind, { ...row, arrived }, args.status);
  if (!isNoAnswerKind(args.kind) && !notification) return skippedResult("match_missing");

  const candidateDevices = isNoAnswerKind(args.kind)
    ? await noAnswerReminderRecipients(db, args.matchId, args.status)
    : await reminderRecipients(db, args.matchId, args.kind);
  // #273. The whole arrival series belongs to `check_in`, not just the +10: these are the
  // "are you coming" pushes, and somebody who has turned that category off has turned off
  // being chased about turning up, whichever nudge in the series is firing.
  const category = isArrivalNudge(args.kind) ? "check_in" : "match_calls";
  const eligibleUserIds = new Set(await eligibleNotificationUserIds(
    db,
    candidateDevices.map((device) => device.userId),
    category,
  ));
  const devices = candidateDevices.filter((device) => eligibleUserIds.has(device.userId));
  if (devices.length === 0) {
    return {
      recipients: 0,
      sent: 0,
      failed: 0,
      retired: 0,
      outcome: "zero_recipients",
      failureReasons: [],
    };
  }
  // State reminders deliberately cross the account-mode boundary for confirmed players;
  // unanswered nudges have already required playing mode above. The marker lets a newer
  // client enter playing mode before opening in either case.
  const results = isNoAnswerKind(args.kind)
    ? (await Promise.all([...new Map(devices.map((device) => [
        `${device.squadName}:${device.needed}`,
        { squadName: device.squadName ?? "Your squad", needed: device.needed ?? 0 },
      ])).values()].map(async (group) => {
        const groupDevices = devices.filter((device) =>
          device.squadName === group.squadName && device.needed === group.needed);
        const groupNotification = reminderNotification(args.kind, {
          ...row, squadName: group.squadName, needed: group.needed,
        }, args.status)!;
        return args.sender(groupDevices.map((device) => device.token), {
          ...groupNotification,
          mode: "playing",
        });
      }))).flat()
    : await args.sender(devices.map((device) => device.token), {
        ...notification!,
        mode: "playing",
      });

  /**
   * **Compare-and-delete, not delete-by-token** — the second blocker Codex New found with a
   * real-database mutation.
   *
   * A device token is registered again on every app launch, so between reading the recipients
   * and Apple answering, the very token being retired can have been refreshed by somebody
   * opening the app. Deleting by token alone removes that live registration on the strength of
   * a `410` that was already stale when it arrived, and the person then silently receives
   * nothing until their next launch.
   *
   * The snapshot's `lastSeenAt` is the guard: retire the row only if it has not been touched
   * since it was read. Apple does supply an invalidation timestamp with `410` that could serve
   * the same purpose; this uses our own recorded time instead, because it needs no trust in a
   * payload shape and is directly testable.
   */
  const seenAt = new Map(devices.map((device) => [device.token, device.lastSeenAt]));
  const dead = results.filter((result) => result.outcome === "retire_token");
  let retired = 0;
  for (const result of dead) {
    const snapshot = seenAt.get(result.token);
    if (!snapshot) continue;
    const removed = await db
      .delete(pushTokens)
      .where(and(eq(pushTokens.token, result.token), lte(pushTokens.lastSeenAt, snapshot)))
      .returning({ token: pushTokens.token });
    retired += removed.length;
  }
  for (const result of results) {
    if (result.outcome === "failed") {
      // Logged with Apple's own reason, because a status alone has already cost this project
      // a diagnosis once.
      console.error("[push] APNs refused a notification", {
        status: result.status,
        reason: result.reason,
      });
    }
  }

  const sent = results.filter((result) => result.outcome === "delivered").length;
  const failed = results.filter((result) => result.outcome === "failed").length;
  const outcome = failed > 0
    ? sent > 0 ? "partial_failure" as const : "failed" as const
    : sent > 0
      ? "delivered" as const
      : "retired_only" as const;
  return {
    recipients: devices.length,
    sent,
    failed,
    retired,
    outcome,
    failureReasons: failureReasons(results),
  };
}
