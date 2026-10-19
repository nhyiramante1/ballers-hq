import { arrivalCommitment } from "@campus-ball/shared/arrivals";
import { and, asc, desc, eq, inArray, isNull, ne } from "drizzle-orm";
import {
  matchPlayers,
  matchRoles,
  matches,
  events,
  profiles,
  squads,
  users,
  venues,
} from "@campus-ball/db";
import type { Db } from "@campus-ball/db";
import type { GuestTapInInput, MatchStatus, PublicMatch, Rsvp } from "@campus-ball/shared";
import { acceptsMatchActions } from "@campus-ball/shared/match-rules";
import { footballDisplayName } from "@campus-ball/shared/player-name";
import {
  expectedTurnout,
  reliabilityBadge,
  showRate,
  type MatchOutcome,
} from "@campus-ball/shared/reliability";
import { ApiError } from "../errors";
import { isLockEffect, notifyGuestRequest, notifyLineupFinalized, notifyMatchLocked } from "../push/match-events";
import { bestEffortApnsSender } from "../push/runtime";
import { loadMatchForUpdate, recordEvent } from "./repository";
import { applyStatusTransition } from "./transition";
import { promoteFromWaitlist } from "./rsvp";
import { profileSeed } from "../profile/model";
import { excludeDemoMatches, isDemoMatchSlug } from "../demo-match/config";
import { acceptableName } from "../moderation/name-filter";
import { fullIdentityUserIds } from "../player/visibility";
import { loadSquadMatchAuthority } from "./authority";
import { controlsRosterSide, resolveRosterSideOrThrow } from "./squad-side";
import { projectMatchResult } from "./service";
import { attendanceClosesAt } from "./attendance-window";
import {
  countsAsConfirmed,
  deriveStatus,
  effectsOfTransition,
  guestsPendingCount,
  isPendingGuest,
  matchEndsAt,
  rsvpCountsAsConfirmed,
} from "./state";

/**
 * Re-exported, not redefined — CB-31.
 *
 * The rule moved to `@campus-ball/shared/handles` so the mobile client can validate against
 * the same normalisation the server applies. It could not before, and the gap was real: `"@@"`
 * passed a client `min(2)` and arrived here to be normalised into an empty handle.
 *
 * The name and behaviour are unchanged, so every caller in this file and its tests still read
 * correctly. Cross-lane edit by Claude OG, declared on the board.
 */
import { normalizeSnapHandle } from "@campus-ball/shared/handles";
export { normalizeSnapHandle };

/**
 * Normalises **and** refuses what normalising leaves empty.
 *
 * **The two steps have to travel together.** `"@@"` satisfies a raw `min(2)` and normalises
 * to `""`, so a schema check alone lets a syntactically valid request store an empty handle.
 * The guest tap-in has always checked after normalising; CB-31's profile edit validated
 * before, which is the blocker Codex New raised — so this is now one declaration used by
 * both, rather than the second copy CN-16 exists to prevent.
 */
export function normalizedSnapHandle(value: string): string {
  const handle = normalizeSnapHandle(value);
  if (handle.length < 2) {
    throw new ApiError("validation_failed", "Snap handle must contain at least two characters");
  }
  return handle;
}

export function normalizeGuestName(value: string): string {
  const name = value.trim();
  if (name.length < 2) throw new ApiError("validation_failed", "Name must contain at least two characters");
  return acceptableName(name, "Guest name");
}

export function assertProfileUpdateCount(updated: number): void {
  if (updated !== 1) throw new Error("Shadow claim did not update exactly one profile");
}

/**
 * Who appears on the public poster's coming list. Verification is deliberately not checked
 * here — a pending guest is shown to the stranger who is looking at the link they were
 * sent — so this asks the answer half of the rule and nothing else.
 */
export function isPublicRosterPlayer(player: { rsvp: Rsvp }): boolean {
  return rsvpCountsAsConfirmed(player.rsvp);
}

export function assertPendingGuestCapacity(pending: number, limit: number): void {
  if (pending >= limit) {
    throw new ApiError("rate_limited", "This match has reached its pending guest limit");
  }
}

export function assertPublicMatchWritable(slug: string): void {
  if (isDemoMatchSlug(slug)) {
    throw new ApiError("rsvp_closed", "The demo match is read-only");
  }
}

/**
 * Delegates to the shared predicate rather than keeping a fourth copy of the four status
 * names. This function *was* the copy the two client mirrors were checked against, and the
 * probe on 2026-08-16 showed that checking them against it was not enough: mutating this
 * list left both clients' tests passing, because each was asserted against its own literal.
 * Now there is one list, and there is nothing left to drift from.
 */
export function assertGuestTapInAllowed(status: MatchStatus): void {
  if (!acceptsMatchActions(status)) {
    throw new ApiError("not_found", "Match is not open for guest tap-in");
  }
}

export function assertUniqueGuestTapIn(isDuplicate: boolean): void {
  if (isDuplicate) {
    throw new ApiError("rate_limited", "This Snap handle already tapped in");
  }
}

type ApprovalGuest = { isVerified: boolean } | null;

export function decideGuestApproval(args: {
  canManageGuests: boolean;
  status: MatchStatus;
  guest: ApprovalGuest;
  isFull: boolean;
}): "approve" | "already_approved" {
  if (!args.canManageGuests) {
    throw new ApiError("forbidden", "Only the caller or a squad organiser can approve guests");
  }
  if (args.status === "cancelled") throw new ApiError("match_cancelled", "This match was cancelled");
  if (args.status === "completed" || args.status === "settled") {
    throw new ApiError("rsvp_closed", "Guest approval is closed");
  }
  if (!args.guest) throw new ApiError("not_found", "Pending guest not found");
  if (args.guest.isVerified) return "already_approved";
  return "approve";
}

export function decideGuestRejection(args: {
  canManageGuests: boolean;
  status: MatchStatus;
  guest: ApprovalGuest;
}): "reject" {
  if (!args.canManageGuests) {
    throw new ApiError("forbidden", "Only the caller or a squad organiser can reject guests");
  }
  if (args.status === "cancelled") throw new ApiError("match_cancelled", "This match was cancelled");
  if (args.status === "completed" || args.status === "settled") {
    throw new ApiError("rsvp_closed", "Guest rejection is closed");
  }
  if (!args.guest) throw new ApiError("not_found", "Pending guest not found");
  if (args.guest.isVerified) {
    throw new ApiError("forbidden", "Only pending guests can be rejected");
  }
  return "reject";
}

type ClaimPlayer = Pick<
  typeof matchPlayers.$inferSelect,
  "id" | "rsvp" | "isVerified" | "checkedInAt" | "attendance"
> & Partial<Pick<typeof matchPlayers.$inferSelect, "firstCommittedAt" | "commitmentTracked" | "arrangedArrivalAt" | "addedAfterFullTimeAt">>;

export type ShadowClaimPlan =
  | {
      kind: "merge";
      memberId: string;
      shadowId: string;
      patch: Pick<ClaimPlayer, "isVerified" | "checkedInAt" | "attendance" | "firstCommittedAt" | "commitmentTracked" | "arrangedArrivalAt" | "addedAfterFullTimeAt"> & { updatedAt: Date };
    }
  | {
      kind: "attach";
      shadowId: string;
      patch: { userId: string; updatedAt: Date };
    };

export function planShadowClaim(
  shadow: ClaimPlayer,
  member: ClaimPlayer | undefined,
  userId: string,
  now: Date,
): ShadowClaimPlan {
  if (!member) {
    return { kind: "attach", shadowId: shadow.id, patch: { userId, updatedAt: now } };
  }
  return {
    kind: "merge",
    memberId: member.id,
    shadowId: shadow.id,
    patch: {
      ...(member.commitmentTracked !== undefined || shadow.commitmentTracked !== undefined ? {
        firstCommittedAt: [member.firstCommittedAt, shadow.firstCommittedAt].filter((date): date is Date => date != null).sort((a,b)=>a.getTime()-b.getTime())[0] ?? null,
        // A missing legacy first commitment remains unknown unless a durable earlier pledge exists.
        commitmentTracked: (member.commitmentTracked ?? false) && (shadow.commitmentTracked ?? false),
        arrangedArrivalAt: member.arrangedArrivalAt ?? shadow.arrangedArrivalAt ?? null,
        addedAfterFullTimeAt: member.addedAfterFullTimeAt ?? shadow.addedAfterFullTimeAt ?? null,
      } : {}),
      isVerified: member.isVerified || shadow.isVerified,
      checkedInAt: member.checkedInAt ?? shadow.checkedInAt,
      attendance: member.attendance === "unknown" ? shadow.attendance : member.attendance,
      updatedAt: now,
    },
  };
}

function publicStatusAllowed(status: string): boolean {
  return status !== "draft";
}

async function loadHistories(db: Db, userIds: string[], now: Date): Promise<Map<string, MatchOutcome[]>> {
  const histories = new Map<string, MatchOutcome[]>();
  if (userIds.length === 0) return histories;
  const rows = await db
    .select({
      userId: matchPlayers.userId,
      attendance: matchPlayers.attendance,
      checkedInAt: matchPlayers.checkedInAt,
      kickoffAt: matches.kickoffAt,
      durationMin: matches.durationMin,
      endedAt: matches.endedAt,
      hostId: matches.hostId,
    })
    .from(matchPlayers)
    .innerJoin(matches, eq(matches.id, matchPlayers.matchId))
    .where(and(inArray(matchPlayers.userId, userIds), ne(matchPlayers.attendance, "unknown")))
    .orderBy(desc(matches.kickoffAt));
  for (const row of excludeDemoMatches(rows)) {
    if (!row.userId || row.attendance === "unknown") continue;
    if (matchEndsAt(row) > now) continue;
    const history = histories.get(row.userId) ?? [];
    history.push({ kickoffAt: row.kickoffAt, attendance: row.attendance, checkedInAt: row.checkedInAt });
    histories.set(row.userId, history);
  }
  return histories;
}

function firstName(displayName: string | null): string {
  return displayName?.trim().split(/\s+/)[0] || "Player";
}

export async function getPublicMatch(
  db: Db,
  slug: string,
  viewerId: string | null = null,
): Promise<PublicMatch> {
  const now = new Date();
  const [base] = await db
    .select({ match: matches, venue: venues, squadName: squads.name, squadTimezone: squads.timezone })
    .from(matches)
    .innerJoin(venues, eq(venues.id, matches.venueId))
    .innerJoin(squads, eq(squads.id, matches.squadId))
    .where(and(eq(matches.slug, slug), isNull(squads.suspendedAt)));
  if (!base || !publicStatusAllowed(base.match.status)) {
    throw new ApiError("not_found", "Match not found");
  }
  const [awaySquad] = base.match.awaySquadId === null
    ? []
    : await db.select({ id: squads.id, name: squads.name, suspendedAt: squads.suspendedAt })
      .from(squads)
      .where(eq(squads.id, base.match.awaySquadId));
  const awayUnavailable = base.match.awaySquadId !== null && (!awaySquad || awaySquad.suspendedAt !== null);
  if (awayUnavailable && (base.match.awaySquadAcceptedAt !== null || now < base.match.kickoffAt)) {
    throw new ApiError("not_found", "Match not found");
  }
  if (base.match.cancelledAt) {
    const [published] = await db.select({ id: events.id }).from(events).where(and(
      eq(events.matchId, base.match.id), eq(events.kind, "match.published"),
    ));
    if (!published) throw new ApiError("not_found", "Match not found");
  }

  const playerRows = await db
    .select({
      player: matchPlayers,
      userName: users.name,
      userImage: users.image,
      profileName: profiles.displayName,
      nickname: profiles.nickname,
      snapHandle: profiles.snapHandle,
      socialPlatform: profiles.socialPlatform,
      suspendedAt: profiles.suspendedAt,
      matchesPlayed: profiles.matchesPlayed,
    })
    .from(matchPlayers)
    .leftJoin(users, eq(users.id, matchPlayers.userId))
    .leftJoin(profiles, eq(profiles.userId, matchPlayers.userId))
    .where(eq(matchPlayers.matchId, base.match.id))
    .orderBy(asc(matchPlayers.rsvpAt));
  const roleRows = await db
    .select({
      role: matchRoles,
      userName: users.name,
      profileName: profiles.displayName,
      nickname: profiles.nickname,
      suspendedAt: profiles.suspendedAt,
    })
    .from(matchRoles)
    .leftJoin(users, eq(users.id, matchRoles.claimedBy))
    .leftJoin(profiles, eq(profiles.userId, matchRoles.claimedBy))
    .where(eq(matchRoles.matchId, base.match.id));
  const confirmedCandidateRows = playerRows.filter((row) => isPublicRosterPlayer(row.player));
  const playerFacts = confirmedCandidateRows.map((row) => ({
    rsvp: row.player.rsvp,
    isVerified: row.player.isVerified,
    arrangedArrivalAt: row.player.arrangedArrivalAt, checkedInAt: row.player.checkedInAt,
    squadId: row.player.squadId,
  }));
  const roleFacts = roleRows.map((row) => ({
    kind: row.role.kind,
    isRequired: row.role.isRequired,
    claimedBy: row.role.claimedBy,
  }));
  const status = deriveStatus({
    publishedAt: base.match.createdAt,
    cancelledAt: base.match.cancelledAt,
    lockedAt: base.match.lockedAt,
    kickoffAt: base.match.kickoffAt,
    durationMin: base.match.durationMin,
    endedAt: base.match.endedAt,
    minPlayers: base.match.minPlayers,
    maxPlayers: base.match.maxPlayers,
    ratingsRevealedAt: base.match.ratingsRevealedAt,
    homeSquadId: base.match.squadId,
    awaySquadId: base.match.awaySquadId,
    awaySquadAcceptedAt: base.match.awaySquadAcceptedAt,
    homeMinPlayers: base.match.homeMinPlayers,
    awayMinPlayers: base.match.awayMinPlayers,
  }, playerFacts, roleFacts, now);
  const finished = status === "completed" || status === "settled";
  const attendanceClose = finished ? await attendanceClosesAt(db, base.match) : null;
  const playedRows = finished ? playerRows.filter(({ player }) =>
    player.attendance === "present" || player.attendance === "late" ||
    (player.attendance === "unknown" && player.checkedInAt !== null &&
      player.checkedInAt <= now && player.checkedInAt < attendanceClose!),
  ) : [];
  const rosterKind = playedRows.length > 0 ? "played" as const : "confirmed" as const;
  // A finished public roster never identifies absentees, including in the fallback list.
  const visiblePlayerRows = !finished ? confirmedCandidateRows
    : rosterKind === "played" ? playedRows
      : confirmedCandidateRows.filter(({ player }) => countsAsConfirmed(player) && player.attendance !== "no_show");
  const userIds = visiblePlayerRows.flatMap((row) => row.player.userId ? [row.player.userId] : []);
  const identityUserIds = await fullIdentityUserIds(db, viewerId, [
    ...userIds,
    ...roleRows.flatMap((row) => row.role.claimedBy ? [row.role.claimedBy] : []),
  ]);
  const histories = await loadHistories(db, userIds, now);
  const confirmed = finished ? visiblePlayerRows.length : playerFacts.filter(countsAsConfirmed).length;
  const confirmedRows = visiblePlayerRows.filter((row) => countsAsConfirmed(row.player));
  const hasHistoricalRate = confirmedRows.some((row) => {
    if (!row.player.userId) return false;
    return (histories.get(row.player.userId)?.length ?? 0) > 0;
  });
  const rates = hasHistoricalRate ? confirmedRows.map((row) => {
    if (!row.player.userId) return 0.8;
    const history = histories.get(row.player.userId) ?? [];
    return history.length === 0 ? 0.8 : showRate(history);
  }) : [];
  const canonicalResult = projectMatchResult(base.match, now);
  const publicResult = canonicalResult?.status === "final" &&
      (canonicalResult.outcome !== null || canonicalResult.forfeitedSide === "both")
    ? {
        status: "final" as const,
        homeName: base.squadName,
        awayName: awaySquad?.name ?? base.match.opponentName,
        outcome: canonicalResult.outcome,
        forfeitedSide: canonicalResult.forfeitedSide,
        homeScore: canonicalResult.homeScore,
        awayScore: canonicalResult.awayScore,
      }
    : null;

  return {
    rosterKind,
    ratingsOpenUntil: status === "completed" && base.match.ratingsRevealAt !== null && now < base.match.ratingsRevealAt
      ? base.match.ratingsRevealAt.toISOString() : null,
    result: publicResult,
    slug: base.match.slug,
    status,
    venueName: base.venue.name,
    venueArea: base.venue.area,
    kickoffAt: base.match.kickoffAt.toISOString(),
    timezone: base.squadTimezone,
    minPlayers: base.match.minPlayers,
    counts: {
      confirmed,
      guestsPending: finished ? 0 : guestsPendingCount(playerFacts),
      expectedTurnout: finished || rates.length === 0 ? null : expectedTurnout(rates),
      checkedIn: visiblePlayerRows.filter((row) => row.player.checkedInAt !== null).length,
    },
    guestSquadChoices: awayUnavailable || awaySquad === undefined
      ? []
      : base.match.awaySquadAcceptedAt !== null
        ? [
          { id: base.match.squadId, name: base.squadName },
          { id: awaySquad.id, name: awaySquad.name },
        ]
        : base.match.awaySquadDeclinedAt === null
          ? [{ id: base.match.squadId, name: base.squadName }]
          : [],
    players: visiblePlayerRows.map((row) => {
      const history = row.player.userId ? histories.get(row.player.userId) ?? [] : [];
      const matchesPlayed = Math.max(row.matchesPlayed ?? 0, history.length);
      const maySeeIdentity = row.player.userId
        ? identityUserIds.has(row.player.userId)
        : true;
      return {
        displayName: row.suspendedAt
          ? "Unavailable player"
          : row.player.userId
          ? maySeeIdentity
            ? footballDisplayName({
                displayName: row.profileName ?? row.userName ?? "Player",
                nickname: row.nickname,
              })
            : firstName(row.profileName ?? row.userName)
          : row.player.guestName ??
            (row.player.guestJerseyNo === null ? "Guest" : `#${row.player.guestJerseyNo}`),
        // Comes from the joined `users` row, so it is null for a guest without a branch
        // saying so. See the note on `publicMatchSchema`.
        avatarUrl: row.suspendedAt ? null : row.userImage ?? null,
        badge: reliabilityBadge(history.length === 0 ? 0.8 : showRate(history), matchesPlayed),
        isVerified: row.player.isVerified,
        jerseyNo: row.player.userId ? null : row.player.guestJerseyNo,
        preferredPosition: row.player.userId || (base.match.homeMinPlayers !== null && (
          row.player.squadId === base.match.squadId ? base.match.homeSharesLineup !== true
            : row.player.squadId === base.match.awaySquadId ? base.match.awaySharesLineup !== true : true
        )) ? null : row.player.guestPreferredPosition,
        snapHandle: row.suspendedAt || !row.player.userId || !maySeeIdentity
          ? null
          : row.snapHandle,
        socialPlatform: row.socialPlatform ?? "snapchat",
      };
    }),
    roles: roleRows.map((row) => ({
      kind: row.role.kind,
      isRequired: row.role.isRequired,
      claimedByName: row.role.claimedBy
        ? row.suspendedAt
          ? "Unavailable player"
          : identityUserIds.has(row.role.claimedBy)
            ? footballDisplayName({
                displayName: row.profileName ?? row.userName ?? "Player",
                nickname: row.nickname,
              })
            : firstName(row.profileName ?? row.userName)
        : null,
    })),
  };
}

export async function tapInAsGuest(
  db: Db,
  slug: string,
  input: GuestTapInInput,
): Promise<PublicMatch> {
  assertPublicMatchWritable(slug);
  const now = new Date();
  const snapHandle = input.snapHandle ? normalizedSnapHandle(input.snapHandle) : null;
  const guestName = normalizeGuestName(input.name);
  const created = await db.transaction(async (tx) => {
    const [match] = await tx
      .select({
        id: matches.id,
        squadId: matches.squadId,
        awaySquadId: matches.awaySquadId,
        awaySquadAcceptedAt: matches.awaySquadAcceptedAt,
        awaySquadDeclinedAt: matches.awaySquadDeclinedAt,
      })
      .from(matches)
      .where(eq(matches.slug, slug));
    if (!match) throw new ApiError("not_found", "Match not found");
    const loaded = await loadMatchForUpdate(tx, match.id);
    const status = deriveStatus(loaded.facts, loaded.players, loaded.roles, new Date());
    assertGuestTapInAllowed(status);
    const rosterSquadId = resolveRosterSideOrThrow({
      match,
      requestedSquadId: input.squadId,
      availableSquadIds: match.awaySquadId === null
        ? []
        : match.awaySquadAcceptedAt !== null
          ? [match.squadId, match.awaySquadId]
          : match.awaySquadDeclinedAt === null
            ? [match.squadId]
            : [],
    });

    const [duplicate] = snapHandle ? await tx
      .select({ id: matchPlayers.id })
      .from(matchPlayers)
      .where(and(
        eq(matchPlayers.matchId, match.id),
        eq(matchPlayers.source, "web_guest"),
        eq(matchPlayers.guestSnap, snapHandle),
      )) : [];
    assertUniqueGuestTapIn(Boolean(duplicate));
    const pendingGuests = loaded.players.filter(isPendingGuest).length;
    const pendingLimit = loaded.facts.maxPlayers ?? 40;
    assertPendingGuestCapacity(pendingGuests, pendingLimit);

    const playerId = crypto.randomUUID();
    await tx.insert(matchPlayers).values({
      id: playerId,
      matchId: match.id,
      guestName,
      guestSnap: snapHandle,
      guestJerseyNo: input.jerseyNo,
      guestPreferredPosition: input.preferredPosition,
      rsvp: "in",
      rsvpAt: now, firstCommittedAt: now, commitmentTracked: true,
      source: "web_guest",
      isVerified: false,
      squadId: rosterSquadId,
    });
    await recordEvent(tx, {
      kind: "guest.tapped_in",
      matchId: match.id,
      payload: { playerId, squadId: rosterSquadId },
    });
    return { matchId: match.id, rosterSquadId };
  });

  await notifyGuestRequest(
    db,
    bestEffortApnsSender(),
    created.matchId,
    guestName,
    created.rosterSquadId,
  );

  return getPublicMatch(db, slug);
}

export async function approveGuest(
  db: Db,
  args: { matchId: string; playerId: string; hostId: string; now?: Date },
): Promise<void> {
  const now = args.now ?? new Date();
  const effects = await db.transaction(async (tx) => {
    const loaded = await loadMatchForUpdate(tx, args.matchId);
    const [match] = await tx
      .select({
        hostId: matches.hostId,
        organizerUserId: matches.organizerUserId,
        squadId: matches.squadId,
        awaySquadId: matches.awaySquadId,
        opponentName: matches.opponentName,
        homeSquadAcceptedAt: matches.homeSquadAcceptedAt,
        homeSquadDeclinedAt: matches.homeSquadDeclinedAt,
        awaySquadAcceptedAt: matches.awaySquadAcceptedAt,
        awaySquadDeclinedAt: matches.awaySquadDeclinedAt,
        lockedAt: matches.lockedAt,
        cancelledAt: matches.cancelledAt,
        kickoffAt: matches.kickoffAt,
      })
      .from(matches)
      .where(eq(matches.id, args.matchId));
    if (!match) throw new ApiError("not_found", "Match not found");
    const statusBefore = deriveStatus(loaded.facts, loaded.players, loaded.roles, now);
    const [guest] = await tx.select().from(matchPlayers).where(and(
      eq(matchPlayers.id, args.playerId),
      eq(matchPlayers.matchId, args.matchId),
      eq(matchPlayers.source, "web_guest"),
    ));
    if (!guest) throw new ApiError("not_found", "Pending guest not found");
    const authority = await loadSquadMatchAuthority(tx, match, args.hostId);
    const persistedSquadId = match.awaySquadId === null
      ? null
      : guest.squadId ?? match.squadId;
    const canManageGuest = controlsRosterSide(match, authority, persistedSquadId);
    if (!canManageGuest) {
      throw new ApiError(
        match.awaySquadId === null ? "forbidden" : "not_found",
        match.awaySquadId === null
          ? "Only the caller or a squad organiser can approve guests"
          : "Pending guest not found",
      );
    }
    const rosterSquadId = resolveRosterSideOrThrow({
      match,
      requestedSquadId: persistedSquadId ?? undefined,
      availableSquadIds: persistedSquadId ? [persistedSquadId] : [],
    });
    const decision = decideGuestApproval({
      canManageGuests: canManageGuest,
      status: statusBefore,
      guest,
      // Capacity limits the relevant pitch side; approval keeps this player confirmed and lets
      // the generated lineup place overflow on the persisted squad bench.
      isFull: false,
    });
    if (decision === "already_approved") return [];

    await tx.update(matchPlayers).set({
      isVerified: true,
      squadId: rosterSquadId,
      ...(arrivalCommitment(guest, match.kickoffAt) === "walk_in" && !guest.checkedInAt ? { checkedInAt: guest.firstCommittedAt!, attendance: "present" as const } : {}),
      updatedAt: now,
    }).where(
      and(eq(matchPlayers.id, args.playerId), eq(matchPlayers.matchId, args.matchId)),
    );
    await recordEvent(tx, {
      kind: "guest.approved",
      matchId: args.matchId,
      userId: args.hostId,
      payload: { playerId: args.playerId, squadId: rosterSquadId },
    });

    await promoteFromWaitlist(tx, args.matchId, now);

    const after = await loadMatchForUpdate(tx, args.matchId);
    const statusAfter = deriveStatus(after.facts, after.players, after.roles, now);
    // Gains the `match.at_risk` announcement this copy was missing. Unreachable today —
    // approving a guest can only raise the confirmed count, never drop it below the
    // threshold — but it was a divergence, and divergences are what this extraction ends.
    await applyStatusTransition(tx, {
      matchId: args.matchId,
      statusBefore,
      lockedAtBefore: loaded.facts.lockedAt,
      statusAfter,
      after,
      now,
    });
    return effectsOfTransition(statusBefore, statusAfter);
  });
  if (isLockEffect(effects)) {
    await notifyMatchLocked(db, bestEffortApnsSender(), args.matchId);
    // CV-137. `applyStatusTransition`'s lock branch runs `generateAutomaticLineupOnLock`
    // unconditionally; this is that generation's own notification, self-gated on `auto` mode.
    await notifyLineupFinalized(db, bestEffortApnsSender(), args.matchId);
  }
}

/** Removes a public tap-in request without granting authority over any confirmed roster row. */
export async function rejectGuest(
  db: Db,
  args: { matchId: string; playerId: string; hostId: string; now?: Date },
): Promise<void> {
  const now = args.now ?? new Date();
  await db.transaction(async (tx) => {
    const loaded = await loadMatchForUpdate(tx, args.matchId);
    const [match] = await tx
      .select({
        hostId: matches.hostId,
        organizerUserId: matches.organizerUserId,
        squadId: matches.squadId,
        awaySquadId: matches.awaySquadId,
        homeSquadAcceptedAt: matches.homeSquadAcceptedAt,
        homeSquadDeclinedAt: matches.homeSquadDeclinedAt,
        awaySquadAcceptedAt: matches.awaySquadAcceptedAt,
        awaySquadDeclinedAt: matches.awaySquadDeclinedAt,
        lockedAt: matches.lockedAt,
        cancelledAt: matches.cancelledAt,
        kickoffAt: matches.kickoffAt,
      })
      .from(matches)
      .where(eq(matches.id, args.matchId));
    if (!match) throw new ApiError("not_found", "Match not found");
    const status = deriveStatus(loaded.facts, loaded.players, loaded.roles, now);
    const [guest] = await tx.select().from(matchPlayers).where(and(
      eq(matchPlayers.id, args.playerId),
      eq(matchPlayers.matchId, args.matchId),
      eq(matchPlayers.source, "web_guest"),
    ));
    if (!guest) throw new ApiError("not_found", "Pending guest not found");
    const authority = await loadSquadMatchAuthority(tx, match, args.hostId);
    const persistedSquadId = match.awaySquadId === null
      ? null
      : guest.squadId ?? match.squadId;
    const canManageGuest = controlsRosterSide(match, authority, persistedSquadId);
    if (!canManageGuest) {
      throw new ApiError(
        match.awaySquadId === null ? "forbidden" : "not_found",
        match.awaySquadId === null
          ? "Only the caller or a squad organiser can reject guests"
          : "Pending guest not found",
      );
    }
    resolveRosterSideOrThrow({
      match,
      requestedSquadId: persistedSquadId ?? undefined,
      availableSquadIds: persistedSquadId ? [persistedSquadId] : [],
    });
    decideGuestRejection({
      canManageGuests: canManageGuest,
      status,
      guest,
    });

    await tx.delete(matchPlayers).where(and(
      eq(matchPlayers.id, args.playerId),
      eq(matchPlayers.matchId, args.matchId),
      eq(matchPlayers.source, "web_guest"),
    ));
    await recordEvent(tx, {
      kind: "guest.rejected",
      matchId: args.matchId,
      userId: args.hostId,
      payload: { playerId: args.playerId, squadId: persistedSquadId },
    });
  });
}

/**
 * Attaches approved and pending shadow history only after the caller has verified
 * ownership of the Snap handle. This is intentionally not exposed as an HTTP route:
 * the frozen contract has no claim endpoint and ordinary profile text is not proof.
 */
export async function claimShadowProfiles(
  db: Db,
  args: { userId: string; verifiedSnapHandle: string; now?: Date },
): Promise<number> {
  const snapHandle = normalizeSnapHandle(args.verifiedSnapHandle);
  const now = args.now ?? new Date();
  return db.transaction(async (tx) => {
    const shadows = await tx.select().from(matchPlayers).where(and(
      eq(matchPlayers.source, "web_guest"),
      eq(matchPlayers.guestSnap, snapHandle),
    )).orderBy(asc(matchPlayers.matchId));
    if (shadows.length === 0) return 0;

    const [user] = await tx.select({ id: users.id, email: users.email, name: users.name })
      .from(users).where(eq(users.id, args.userId));
    if (!user) throw new ApiError("not_found", "User not found");
    await tx.insert(profiles).values(profileSeed(user)).onConflictDoNothing();

    for (const shadow of shadows) {
      const before = await loadMatchForUpdate(tx, shadow.matchId);
      const statusBefore = deriveStatus(before.facts, before.players, before.roles, now);
      const [member] = await tx.select().from(matchPlayers).where(and(
        eq(matchPlayers.matchId, shadow.matchId),
        eq(matchPlayers.userId, args.userId),
      ));
      const plan = planShadowClaim(shadow, member, args.userId, now);
      if (plan.kind === "merge") {
        await tx.update(matchPlayers).set(plan.patch).where(eq(matchPlayers.id, plan.memberId));
        await tx.delete(matchPlayers).where(eq(matchPlayers.id, plan.shadowId));
      } else {
        await tx.update(matchPlayers).set(plan.patch).where(eq(matchPlayers.id, plan.shadowId));
      }
      await recordEvent(tx, {
        kind: "guest.shadow_claimed",
        matchId: shadow.matchId,
        userId: args.userId,
        payload: {
          shadowPlayerId: shadow.id,
          resolvedPlayerId: plan.kind === "merge" ? plan.memberId : plan.shadowId,
        },
      });
      await promoteFromWaitlist(tx, shadow.matchId, now);
      const after = await loadMatchForUpdate(tx, shadow.matchId);
      const statusAfter = deriveStatus(after.facts, after.players, after.roles, now);
      /**
       * **The gap this fixes, on the owner's explicit instruction (2026-08-16).**
       *
       * This wrote `status` and announced `at_risk`, and did nothing else — no conditional
       * conversion, no `lockedAt` stamp, no `match.locked`. A match that locked through a
       * shadow claim therefore stored `status = "locked"` with `lockedAt` still null, and
       * `deriveStatus` reads exactly that field to tell AT_RISK from FILLING. So the next
       * drop below threshold would read as "not there yet" rather than "was on, now isn't",
       * the squad would never be told the game was in trouble, and `adjudicateNoShows`
       * would skip the match as `never_locked` — no attendance recorded for a ball that was
       * really on.
       *
       * Reachability is narrow and was worth stating rather than assuming: the merge branch
       * can only hold the confirmed count level or lower it, so the lock has to come from
       * the `promoteFromWaitlist` call above, which can raise it. That is possible but not
       * common, and the path is not currently exposed as an HTTP route. It is fixed anyway
       * — a transaction that is wrong only when rarely reached is still wrong, and the next
       * person to route it would inherit the bug rather than write it.
       */
      await applyStatusTransition(tx, {
        matchId: shadow.matchId,
        statusBefore,
        lockedAtBefore: before.facts.lockedAt,
        statusAfter,
        after,
        now,
      });
    }
    const updatedProfiles = await tx.update(profiles).set({ claimedShadowAt: now, updatedAt: now })
      .where(eq(profiles.userId, args.userId)).returning({ userId: profiles.userId });
    assertProfileUpdateCount(updatedProfiles.length);
    return shadows.length;
  });
}
