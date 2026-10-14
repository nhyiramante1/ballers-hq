import { and, asc, desc, eq, inArray, isNull, or } from "drizzle-orm";
import {
  events,
  matchPlayers,
  matchRoles,
  matches,
  profiles,
  squadMembers,
  squads,
  userBlocks,
  venues,
  type Db,
} from "@campus-ball/db";
import { countsAsConfirmed } from "@campus-ball/shared/match-rules";
import type { Rsvp } from "@campus-ball/shared";
import type { ApnsSender } from "../push/apns";
import { sendAppNotification } from "../push/transactional";
import { loadSquadMatchAuthority } from "./authority";
import { ApiError } from "../errors";
import { loadMatchForUpdate, matchFactsFromRow, recordEvent, type DbLike } from "./repository";
import { deriveStatus } from "./state";

const FINAL_GAP_MS = 20 * 60_000;
const REMIND_COOLDOWN_MS = 30 * 60_000;
const PROGRESS_EVENT = "notification.filling_progress.sent";
const MANUAL_EVENT = "notification.squad_reminder.sent";
const PLAYER_PING_EVENT = "notification.player_ping.sent";

type SideProgress = {
  squadId: string;
  squadName: string;
  confirmed: number;
  threshold: number;
  remaining: number;
};

function eventSquadAndRemaining(payload: unknown): { squadId?: string; remaining?: number } {
  if (!payload || typeof payload !== "object") return {};
  return {
    ...(typeof (payload as { squadId?: unknown }).squadId === "string"
      ? { squadId: (payload as { squadId: string }).squadId }
      : {}),
    ...(typeof (payload as { remaining?: unknown }).remaining === "number"
      ? { remaining: (payload as { remaining: number }).remaining }
      : {}),
  };
}

function eventTargetUserId(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const value = (payload as { targetUserId?: unknown }).targetUserId;
  return typeof value === "string" ? value : null;
}

function sideProgress(
  match: {
    squadId: string;
    awaySquadId: string | null;
    minPlayers: number;
    homeMinPlayers: number | null;
    awayMinPlayers: number | null;
  },
  players: readonly { squadId?: string | null; rsvp: Rsvp; isVerified: boolean }[],
  names: ReadonlyMap<string, string>,
  squadId: string,
): SideProgress {
  const threshold = squadId === match.squadId
    ? match.homeMinPlayers ?? match.minPlayers
    : match.awayMinPlayers ?? match.minPlayers;
  const confirmed = players.filter((player) => countsAsConfirmed(player) &&
    (match.awaySquadId === null || player.squadId === squadId)).length;
  return {
    squadId,
    squadName: names.get(squadId) ?? "Your squad",
    confirmed,
    threshold,
    remaining: Math.max(0, threshold - confirmed),
  };
}

async function eligibleUnansweredUserIds(
  db: DbLike,
  args: { matchId: string; squadId: string; sourceUserId: string },
): Promise<string[]> {
  const roster = await db.select({ userId: matchPlayers.userId })
    .from(matchPlayers).where(eq(matchPlayers.matchId, args.matchId));
  const answered = new Set(roster.flatMap((row) => row.userId ? [row.userId] : []));
  const members = await db.select({ userId: squadMembers.userId })
    .from(squadMembers)
    .innerJoin(profiles, eq(profiles.userId, squadMembers.userId))
    .where(and(
      eq(squadMembers.squadId, args.squadId),
      eq(profiles.appMode, "playing"),
      isNull(profiles.suspendedAt),
    ));
  const candidateIds = members.flatMap((row) =>
    row.userId === args.sourceUserId || answered.has(row.userId) ? [] : [row.userId]);
  if (candidateIds.length === 0) return [];
  const blocks = await db.select({
    blockerId: userBlocks.blockerId,
    blockedUserId: userBlocks.blockedUserId,
  }).from(userBlocks).where(or(
    and(eq(userBlocks.blockerId, args.sourceUserId), inArray(userBlocks.blockedUserId, candidateIds)),
    and(inArray(userBlocks.blockerId, candidateIds), eq(userBlocks.blockedUserId, args.sourceUserId)),
  ));
  const blocked = new Set(blocks.map((row) =>
    row.blockerId === args.sourceUserId ? row.blockedUserId : row.blockerId));
  return candidateIds.filter((userId) => !blocked.has(userId));
}

async function deliver(
  db: Db,
  sender: ApnsSender | null,
  args: {
    matchId: string;
    slug: string;
    sourceUserId: string;
    progress: SideProgress;
    title: string;
    body: string;
  },
): Promise<void> {
  const recipients = await eligibleUnansweredUserIds(db, {
    matchId: args.matchId,
    squadId: args.progress.squadId,
    sourceUserId: args.sourceUserId,
  });
  await sendAppNotification(db, sender, recipients, {
    title: args.title,
    body: args.body,
    slug: args.slug,
    mode: "playing",
  }, { category: "squad_reach" });
}

/** Claims and sends the two-to-go / one-to-go milestone caused by one confirmation. */
export async function notifyNearTargetProgress(
  db: Db,
  sender: ApnsSender | null,
  args: { matchId: string; userId: string; now?: Date },
): Promise<boolean> {
  const now = args.now ?? new Date();
  const notice = await db.transaction(async (tx) => {
    const loaded = await loadMatchForUpdate(tx, args.matchId);
    const match = loaded.match;
    if (!match) throw new ApiError("not_found", "Match not found");
    if (deriveStatus(loaded.facts, loaded.players, loaded.roles, now) !== "filling" ||
        now.getTime() >= match.kickoffAt.getTime() - FINAL_GAP_MS) {
      return null;
    }
    const player = loaded.players.find((row) => row.userId === args.userId);
    if (!player || !countsAsConfirmed(player)) return null;
    const squadId = match.awaySquadId === null
      ? match.squadId
      : player.squadId;
    if (!squadId) return null;
    const sides = await tx.select({ id: squads.id, name: squads.name })
      .from(squads).where(inArray(squads.id, [match.squadId, ...(match.awaySquadId ? [match.awaySquadId] : [])]));
    const progress = sideProgress(match, loaded.players, new Map(sides.map((side) => [side.id, side.name])), squadId);
    if (progress.remaining !== 1 && progress.remaining !== 2) return null;
    const prior = await tx.select({ payload: events.payload }).from(events).where(and(
      eq(events.matchId, args.matchId), eq(events.kind, PROGRESS_EVENT),
    ));
    if (prior.some((row) => {
      const event = eventSquadAndRemaining(row.payload);
      return event.squadId === squadId && event.remaining === progress.remaining;
    })) return null;
    await recordEvent(tx, {
      kind: PROGRESS_EVENT,
      matchId: args.matchId,
      userId: args.userId,
      payload: { squadId, remaining: progress.remaining, confirmed: progress.confirmed },
    });
    return { progress, slug: match.slug, sourceUserId: match.hostId };
  });
  if (!notice) return false;
  await deliver(db, sender, {
    matchId: args.matchId,
    slug: notice.slug,
    sourceUserId: notice.sourceUserId,
    progress: notice.progress,
    title: `${notice.progress.squadName}: ${notice.progress.confirmed} in, ${notice.progress.remaining} to go`,
    body: "Your squad is close. Are you in?",
  }).catch(() => undefined);
  return true;
}

export type SquadReminderAvailability = {
  canRemind: boolean;
  canPingMember: boolean;
  squadId: string | null;
  nextAvailableAt: Date | null;
};

/** Read-only lifecycle input for button state. Writes use loadMatchForUpdate instead. */
async function loadMatchForReminderAvailability(db: Db, matchId: string) {
  const [match] = await db.select().from(matches).where(eq(matches.id, matchId));
  if (!match) throw new ApiError("not_found", "Match not found");
  const players = await db.select().from(matchPlayers)
    .where(eq(matchPlayers.matchId, matchId))
    .orderBy(asc(matchPlayers.rsvpAt));
  const roles = await db.select().from(matchRoles).where(eq(matchRoles.matchId, matchId));
  return {
    match,
    facts: matchFactsFromRow(match),
    players: players.map((player) => ({
      rsvp: player.rsvp,
      isVerified: player.isVerified,
      squadId: player.squadId,
    })),
    roles: roles.map((role) => ({
      kind: role.kind,
      isRequired: role.isRequired,
      claimedBy: role.claimedBy,
    })),
  };
}

async function controlledSideIds(
  db: Parameters<typeof loadSquadMatchAuthority>[0],
  match: Parameters<typeof loadSquadMatchAuthority>[1],
  userId: string,
  now: Date,
): Promise<string[]> {
  const authority = await loadSquadMatchAuthority(db, match, userId, now);
  return [
    ...(authority.controlsHome ? [match.squadId] : []),
    ...(authority.controlsAway && match.awaySquadId ? [match.awaySquadId] : []),
  ];
}

/** Plain-read button state; the write repeats every check under the match lock. */
export async function squadReminderAvailability(
  db: Db,
  args: { matchId: string; userId: string; preferredSquadId?: string | null; now?: Date },
): Promise<SquadReminderAvailability> {
  const now = args.now ?? new Date();
  const loaded = await loadMatchForReminderAvailability(db, args.matchId);
  const match = loaded.match;
  const controlled = await controlledSideIds(db, match, args.userId, now);
  const hasPreferredSide = args.preferredSquadId !== undefined && args.preferredSquadId !== null;
  const squadId = hasPreferredSide
    ? controlled.includes(args.preferredSquadId!) ? args.preferredSquadId! : null
    : controlled.length === 1 ? controlled[0]! : null;
  if (!squadId || deriveStatus(loaded.facts, loaded.players, loaded.roles, now) !== "filling" ||
      now.getTime() >= match.kickoffAt.getTime() - FINAL_GAP_MS) {
    return { canRemind: false, canPingMember: false, squadId, nextAvailableAt: null };
  }
  const sides = await db.select({ id: squads.id, name: squads.name }).from(squads)
    .where(inArray(squads.id, [match.squadId, ...(match.awaySquadId ? [match.awaySquadId] : [])]));
  const progress = sideProgress(match, loaded.players, new Map(sides.map((side) => [side.id, side.name])), squadId);
  if (progress.remaining === 0) {
    return { canRemind: false, canPingMember: false, squadId, nextAvailableAt: null };
  }
  const recent = await db.select({ createdAt: events.createdAt, payload: events.payload }).from(events)
    .where(and(eq(events.matchId, args.matchId), eq(events.kind, MANUAL_EVENT)))
    .orderBy(desc(events.createdAt));
  // Owners, managers and the caller share one cooldown for the side they control.
  // The opposite side retains its independent opportunity to ask its own members.
  const last = recent.find((row) => eventSquadAndRemaining(row.payload).squadId === squadId);
  const nextAvailableAt = last ? new Date(last.createdAt.getTime() + REMIND_COOLDOWN_MS) : null;
  return {
    canRemind: nextAvailableAt === null || nextAvailableAt <= now,
    canPingMember: true,
    squadId,
    nextAvailableAt,
  };
}

/** One owner/admin/host ask, claimed transactionally before best-effort APNs delivery. */
export async function remindSquad(
  db: Db,
  sender: ApnsSender | null,
  args: { matchId: string; userId: string; squadId?: string | null; now?: Date },
): Promise<{ nextAvailableAt: Date }> {
  const now = args.now ?? new Date();
  const notice = await db.transaction(async (tx) => {
    const loaded = await loadMatchForUpdate(tx, args.matchId);
    const match = loaded.match;
    if (!match) throw new ApiError("not_found", "Match not found");
    const controlled = await controlledSideIds(tx, match, args.userId, now);
    const squadId = args.squadId !== undefined && args.squadId !== null
      ? controlled.includes(args.squadId) ? args.squadId : null
      : controlled.length === 1 ? controlled[0]! : null;
    if (!squadId) throw new ApiError("forbidden", "Only the caller or a squad owner or admin can remind this squad");
    const status = deriveStatus(loaded.facts, loaded.players, loaded.roles, now);
    if (match.lockedAt !== null || (status !== "filling" && status !== "locked")) {
      throw new ApiError("rsvp_closed", "Squad reminders are only available while the match is filling");
    }
    if (now.getTime() >= match.kickoffAt.getTime() - FINAL_GAP_MS) {
      throw new ApiError("rsvp_closed", "Squad reminders close 20 minutes before kickoff");
    }
    const sideRows = await tx.select({ id: squads.id, name: squads.name, timezone: squads.timezone })
      .from(squads).where(inArray(squads.id, [match.squadId, ...(match.awaySquadId ? [match.awaySquadId] : [])]));
    const names = new Map(sideRows.map((side) => [side.id, side.name]));
    const progress = sideProgress(match, loaded.players, names, squadId);
    if (progress.remaining === 0) throw new ApiError("validation_failed", "This squad is no longer short");
    const recent = await tx.select({ createdAt: events.createdAt, payload: events.payload }).from(events)
      .where(and(eq(events.matchId, args.matchId), eq(events.kind, MANUAL_EVENT)))
      .orderBy(desc(events.createdAt));
    const last = recent.find((row) => eventSquadAndRemaining(row.payload).squadId === squadId);
    const nextAllowed = last ? new Date(last.createdAt.getTime() + REMIND_COOLDOWN_MS) : null;
    if (nextAllowed && nextAllowed > now) {
      throw new ApiError("rate_limited", `This squad can be reminded again at ${nextAllowed.toISOString()}`);
    }
    const [actor] = await tx.select({ displayName: profiles.displayName }).from(profiles)
      .where(eq(profiles.userId, args.userId));
    const [venue] = await tx.select({ name: venues.name }).from(venues)
      .where(eq(venues.id, match.venueId));
    await recordEvent(tx, {
      kind: MANUAL_EVENT,
      matchId: args.matchId,
      userId: args.userId,
      payload: { squadId, remaining: progress.remaining },
      createdAt: now,
    });
    return {
      progress,
      slug: match.slug,
      sourceUserId: args.userId,
      actorName: actor?.displayName ?? "A squadmate",
      venueName: venue?.name ?? "the pitch",
      timezone: sideRows.find((side) => side.id === squadId)?.timezone ?? "UTC",
      kickoffAt: match.kickoffAt,
    };
  });
  const time = new Intl.DateTimeFormat("en-US", {
    hour: "numeric", minute: "2-digit", hour12: true, timeZone: notice.timezone,
  }).format(notice.kickoffAt);
  await deliver(db, sender, {
    matchId: args.matchId,
    slug: notice.slug,
    sourceUserId: notice.sourceUserId,
    progress: notice.progress,
    title: `${notice.actorName} is asking: ${notice.progress.squadName} needs ${notice.progress.remaining} more`,
    body: `${notice.venueName}, ${time}. Are you in?`,
  }).catch(() => undefined);
  return { nextAvailableAt: new Date(now.getTime() + REMIND_COOLDOWN_MS) };
}

/** One organiser asks one unanswered member; all organisers share that target's 30-minute clock. */
export async function pingSquadMember(
  db: Db,
  sender: ApnsSender | null,
  args: { matchId: string; userId: string; squadId: string; targetUserId: string; now?: Date },
): Promise<{ nextAvailableAt: Date }> {
  const now = args.now ?? new Date();
  const notice = await db.transaction(async (tx) => {
    const loaded = await loadMatchForUpdate(tx, args.matchId);
    const match = loaded.match;
    if (!match) throw new ApiError("not_found", "Match not found");
    const controlled = await controlledSideIds(tx, match, args.userId, now);
    if (!controlled.includes(args.squadId)) {
      throw new ApiError("forbidden", "Only the caller or a squad owner or admin can ping this squad");
    }
    const status = deriveStatus(loaded.facts, loaded.players, loaded.roles, now);
    if (match.lockedAt !== null || status !== "filling") {
      throw new ApiError("rsvp_closed", "Player pings are only available while the match is filling");
    }
    if (now.getTime() >= match.kickoffAt.getTime() - FINAL_GAP_MS) {
      throw new ApiError("rsvp_closed", "Player pings close 20 minutes before kickoff");
    }
    const sideRows = await tx.select({ id: squads.id, name: squads.name, timezone: squads.timezone })
      .from(squads).where(inArray(squads.id, [match.squadId, ...(match.awaySquadId ? [match.awaySquadId] : [])]));
    const progress = sideProgress(
      match,
      loaded.players,
      new Map(sideRows.map((side) => [side.id, side.name])),
      args.squadId,
    );
    if (progress.remaining === 0) throw new ApiError("validation_failed", "This squad is no longer short");
    const eligible = await eligibleUnansweredUserIds(tx, {
      matchId: args.matchId,
      squadId: args.squadId,
      sourceUserId: args.userId,
    });
    if (!eligible.includes(args.targetUserId)) {
      throw new ApiError("validation_failed", "This player cannot be pinged for this match");
    }
    const recent = await tx.select({ createdAt: events.createdAt, payload: events.payload }).from(events)
      .where(and(eq(events.matchId, args.matchId), eq(events.kind, PLAYER_PING_EVENT)))
      .orderBy(desc(events.createdAt));
    const last = recent.find((row) => eventTargetUserId(row.payload) === args.targetUserId);
    const nextAllowed = last ? new Date(last.createdAt.getTime() + REMIND_COOLDOWN_MS) : null;
    if (nextAllowed && nextAllowed > now) {
      throw new ApiError("rate_limited", `This player can be pinged again at ${nextAllowed.toISOString()}`);
    }
    const [actor] = await tx.select({ displayName: profiles.displayName }).from(profiles)
      .where(eq(profiles.userId, args.userId));
    const [venue] = await tx.select({ name: venues.name }).from(venues).where(eq(venues.id, match.venueId));
    await recordEvent(tx, {
      kind: PLAYER_PING_EVENT,
      matchId: args.matchId,
      userId: args.userId,
      payload: { squadId: args.squadId, targetUserId: args.targetUserId },
      createdAt: now,
    });
    return {
      slug: match.slug,
      targetUserId: args.targetUserId,
      actorName: actor?.displayName ?? "A squad organiser",
      squadName: progress.squadName,
      venueName: venue?.name ?? "the pitch",
      timezone: sideRows.find((side) => side.id === args.squadId)?.timezone ?? "UTC",
      kickoffAt: match.kickoffAt,
    };
  });
  const time = new Intl.DateTimeFormat("en-US", {
    hour: "numeric", minute: "2-digit", hour12: true, timeZone: notice.timezone,
  }).format(notice.kickoffAt);
  await sendAppNotification(db, sender, [notice.targetUserId], {
    title: `${notice.actorName} is asking if you're in for ${notice.squadName}`,
    body: `${notice.venueName}, ${time}. Tap to answer.`,
    slug: notice.slug,
    mode: "playing",
  }, { category: "squad_reach" }).catch(() => undefined);
  return { nextAvailableAt: new Date(now.getTime() + REMIND_COOLDOWN_MS) };
}
