import { refreshProvisionalAutomaticLineup } from "../lineup/service";
import { arrivalAttendance, defaultVouchArrival, validVouchArrival } from "@campus-ball/shared/arrivals";
import { loadSquadMatchAuthority } from "./authority";
import { controlledRosterSquadIds } from "./squad-side";
import { and, asc, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { attendanceReports, events, matchPlayers, matches, type Db } from "@campus-ball/db";
import type { Attendance, MatchStatus, PlayerSource, Rsvp } from "@campus-ball/shared";
import { dropOutCountsAsNoShow } from "@campus-ball/shared/reminders";
import { ApiError } from "../errors";
import { demoAttendanceExclusionReason } from "../demo-match/config";
import { shouldTransferAtAttendanceClose, transferHostLocked } from "./host";
import { notifyHostTransferred } from "../push/match-events";
import { bestEffortApnsSender } from "../push/runtime";
import { loadMatchForUpdate, recordEvent, type DbLike } from "./repository";
import { countsAsConfirmed, deriveStatus } from "./state";
import { attendanceClosesAt } from "./attendance-window";
import { notifyRatingPrompt } from "../push/rating-prompts";
import { maybeRevealRatingsEarly, revealAfterAttendanceRepair } from "../rating/service";
import { recomputeLatenessInTransaction } from "../rating/lateness";
import { scheduleResultCardWarm } from "./result-card-warm";
import { checkInAttendance } from "@campus-ball/shared/match-rules";
import { hasMatchAttendance } from "./played";
import { notPlayedState } from "./not-played-state";
import { attended } from "@campus-ball/shared/rating";
import { notifyNewPlayerToRate } from "../push/new-player-to-rate";

type AttendancePlayer = {
  id: string;
  userId: string | null;
  rsvp: Rsvp;
  /** Needed only for the `host_added` exclusion below, and only that. */
  source: PlayerSource;
  checkedInAt: Date | null;
  attendance: Attendance;
  lastRsvpOutAt: Date | null;
};

export function lockSnapshotPayload(playerIds: readonly string[]): { confirmedPlayerIds: string[] } {
  return { confirmedPlayerIds: [...playerIds] };
}

export function lockedSnapshotPlayerIds(payload: unknown): string[] | null {
  if (!payload || typeof payload !== "object" || !("confirmedPlayerIds" in payload) ||
      !Array.isArray(payload.confirmedPlayerIds) ||
      !payload.confirmedPlayerIds.every((value) => typeof value === "string")) {
    return null;
  }
  return payload.confirmedPlayerIds;
}

function adjudicatedPlayerIds(payload: unknown): string[] | null {
  if (!payload || typeof payload !== "object" || !("markedPlayerIds" in payload) ||
      !Array.isArray(payload.markedPlayerIds) ||
      !payload.markedPlayerIds.every((value) => typeof value === "string")) {
    return null;
  }
  return payload.markedPlayerIds;
}

export function selectNoShowCandidates(
  snapshotPlayerIds: readonly string[],
  players: readonly AttendancePlayer[],
  kickoffAt: Date,
): string[] {
  const snapshot = new Set(snapshotPlayerIds);
  return players
    .filter((player) =>
      snapshot.has(player.id) &&
      /**
       * **Excluded by `source`, deliberately not by "has no account".** CB-30's third piece,
       * and the owner's decision on 2026-08-16.
       *
       * A `host_added` row has no `userId` and no `guestSnap`; `addPlayerInput` carries no
       * account identity. `claimShadowProfiles` attaches a guest to a real account by
       * matching `source = 'web_guest'` **and** `guestSnap`, so a host-added row has no key
       * to ever be claimed by and can never become a person. Marking it a no-show therefore
       * writes to nobody: reliability is keyed on `userId`, so the mark feeds nothing, and
       * there is no account to contest it — CV-35's vouching gives the *host* or a
       * checked-in player a voice, never the accountless player themselves.
       *
       * **Scoping this by `userId === null` instead would silently gut the guest-to-account
       * bridge.** An approved web guest is also accountless right now, but has a path to an
       * account, and `resolvedSnapshotPlayerIds` makes adjudication follow that merge so
       * their history is correctly inherited. Both agents proposed the broad version
       * independently before anyone checked `claimShadowProfiles`, which is why the narrow
       * predicate is spelled out here rather than left to be re-derived.
       */
      player.source !== "host_added" &&
      player.checkedInAt === null &&
      player.attendance === "unknown" &&
      player.rsvp !== "waitlist" &&
      (player.rsvp !== "out" ||
        player.lastRsvpOutAt === null ||
        dropOutCountsAsNoShow(kickoffAt, player.lastRsvpOutAt)))
    .map((player) => player.id);
}

export function resolvedSnapshotPlayerIds(
  snapshotPlayerIds: readonly string[],
  claims: readonly { shadowPlayerId: string; resolvedPlayerId: string }[],
): string[] {
  const resolved = new Map(claims.map((claim) => [claim.shadowPlayerId, claim.resolvedPlayerId]));
  return [...new Set(snapshotPlayerIds.map((id) => resolved.get(id) ?? id))];
}

function shadowClaim(payload: unknown): { shadowPlayerId: string; resolvedPlayerId: string } | null {
  if (!payload || typeof payload !== "object" ||
      !("shadowPlayerId" in payload) || typeof payload.shadowPlayerId !== "string" ||
      !("resolvedPlayerId" in payload) || typeof payload.resolvedPlayerId !== "string") {
    return null;
  }
  return { shadowPlayerId: payload.shadowPlayerId, resolvedPlayerId: payload.resolvedPlayerId };
}

export type VouchDecision = "vouch" | "already_resolved";

/**
 * **The host keeps the power they always had (Claude OG at merge, 2026-10-14).** The repair limits
 * (took part, a location-verified check-in) widen who may vouch; they must not take the vouch away
 * from a host who organised without playing or ran a match nobody checked in at. Sides still apply:
 * on a squad match the host vouches only for their own side.
 */
/**
 * **Who can be vouched for: marked absent, or never recorded while confirmed** (owner, 2026-10-14).
 * Attendance close only marks the roster confirmed at lock, so somebody who joined after the lock
 * and did not check in stays `unknown` forever: never absent, never present, unable to rate or be
 * rated, and until now out of reach of a vouch. A confirmed `unknown` is repairable like a no-show.
 */
export function isRepairableAttendance(attendance: Attendance, subjectConfirmed: boolean): boolean {
  return attendance === "no_show" || (attendance === "unknown" && subjectConfirmed);
}

export function canVouchAttendance(args: {
  status: MatchStatus;
  isHost: boolean;
  isSelf: boolean;
  isTeammate: boolean;
  reporterAttended: boolean;
  hasVerifiedCheckIn: boolean;
  subjectAttendance: Attendance;
  subjectConfirmed?: boolean;
}): boolean {
  return (args.status === "completed" || args.status === "live") && !args.isSelf &&
    isRepairableAttendance(args.subjectAttendance, args.subjectConfirmed === true) &&
    args.isTeammate && (args.isHost || args.reporterAttended);
}

export function decideVouch(args: {
  status: MatchStatus;
  isHost: boolean;
  isSelf: boolean;
  isTeammate: boolean;
  reporterAttended: boolean;
  hasVerifiedCheckIn: boolean;
  subjectAttendance: Attendance;
  subjectConfirmed?: boolean;
}): VouchDecision {
  if (args.status === "settled") throw new ApiError("rsvp_closed", "Attendance review has closed");
  if (args.status !== "completed" && args.status !== "live") throw new ApiError("rsvp_closed", "Attendance review is not open");
  if (args.isSelf) throw new ApiError("forbidden", "Only someone who took part may vouch for a teammate");
  if (!args.isTeammate || (!args.isHost && !args.reporterAttended)) {
    throw new ApiError("forbidden", "Only someone who took part may vouch for a teammate");
  }
  if (!isRepairableAttendance(args.subjectAttendance, args.subjectConfirmed === true)) return "already_resolved";
  return "vouch";
}

function wasLocationVerified(payload: unknown): boolean {
  return payload !== null && typeof payload === "object" &&
    "verificationSkipped" in payload && payload.verificationSkipped === false;
}

export function attendanceVouchUndo(payload: unknown): { playerId: string; byHost: boolean } | null {
  if (payload === null || typeof payload !== "object" ||
      !("playerId" in payload) || typeof payload.playerId !== "string" ||
      !("byHost" in payload) || typeof payload.byHost !== "boolean") return null;
  return { playerId: payload.playerId, byHost: payload.byHost };
}

export async function hasLocationVerifiedCheckIn(db: DbLike, matchId: string): Promise<boolean> {
  const checkIns = await db.select({ payload: events.payload }).from(events).where(and(
    eq(events.matchId, matchId),
    inArray(events.kind, ["attendance.present", "attendance.late"]),
  ));
  return checkIns.some((event) => wasLocationVerified(event.payload));
}

export async function adjudicateNoShows(
  db: Db,
  args: { matchId: string; now?: Date },
): Promise<string[]> {
  const now = args.now ?? new Date();
  const outcome = await db.transaction(async (tx) => {
    const loaded = await loadMatchForUpdate(tx, args.matchId);
    // A not-played match may be restored. Do not leave an irreversible skipped-close marker.
    if (loaded.match && await notPlayedState(tx, loaded.match)) return { markedIds: [], transferredTo: null };
    if (now < await attendanceClosesAt(tx, { id: args.matchId, ...loaded.facts })) {
      throw new ApiError("rsvp_closed", "Attendance cannot close before the check-in window ends");
    }

    const [existing] = await tx.select({ kind: events.kind, payload: events.payload }).from(events).where(and(
      eq(events.matchId, args.matchId),
      inArray(events.kind, ["attendance.close.adjudicated", "attendance.close.skipped"]),
    ));
    if (existing?.kind === "attendance.close.skipped") {
      return { markedIds: [], transferredTo: null };
    }
    const existingIds = adjudicatedPlayerIds(existing?.payload);
    if (existingIds) return { markedIds: existingIds, transferredTo: null, closed: true };

    const [matchIdentity] = await tx.select({ hostId: matches.hostId }).from(matches)
      .where(eq(matches.id, args.matchId));
    const demoExclusion = demoAttendanceExclusionReason(matchIdentity?.hostId ?? null);
    if (demoExclusion) {
      await recordEvent(tx, {
        kind: "attendance.close.skipped",
        matchId: args.matchId,
        payload: { reason: demoExclusion },
      });
      return { markedIds: [], transferredTo: null };
    }

    if (loaded.facts.cancelledAt) {
      await recordEvent(tx, {
        kind: "attendance.close.skipped",
        matchId: args.matchId,
        payload: { reason: "cancelled" },
      });
      return { markedIds: [], transferredTo: null };
    }

    if (!await hasMatchAttendance(tx, args.matchId)) {
      await recordEvent(tx, { kind: "attendance.close.adjudicated", matchId: args.matchId,
        payload: { markedPlayerIds: [], reason: "nobody_present" } });
      return { markedIds: [], transferredTo: null };
    }

    const snapshotSource = loaded.facts.lockedAt === null
      ? "confirmed_at_close" as const
      : "locked_and_confirmed_at_close" as const;
    let rawSnapshotPlayerIds: string[] | null;
    if (snapshotSource === "confirmed_at_close") {
      rawSnapshotPlayerIds = loaded.players.filter(countsAsConfirmed).map((player) => player.id);
    } else {
      const [lockedEvent] = await tx.select({ payload: events.payload }).from(events).where(and(
        eq(events.matchId, args.matchId),
        eq(events.kind, "match.locked"),
      )).orderBy(asc(events.createdAt));
      rawSnapshotPlayerIds = lockedSnapshotPlayerIds(lockedEvent?.payload);
      if (!rawSnapshotPlayerIds) {
        // Old lock events did not preserve the roster. Guessing from today's RSVP would
        // punish people incorrectly after later RSVP changes, so legacy matches are left alone.
        await recordEvent(tx, {
          kind: "attendance.close.skipped",
          matchId: args.matchId,
          payload: { reason: "missing_lock_snapshot" },
        });
        return { markedIds: [], transferredTo: null };
      }
    }

    const claimRows = await tx.select({ payload: events.payload }).from(events).where(and(
      eq(events.matchId, args.matchId),
      eq(events.kind, "guest.shadow_claimed"),
    ));
    const claims = claimRows.flatMap((row) => {
      const claim = shadowClaim(row.payload);
      return claim ? [claim] : [];
    });
    // Keep the locked roster for dropout accountability, and include players who confirmed
    // later so an unchecked late joiner does not remain unknown forever. Resolve guest claims
    // after combining both sources, deduplicating a player who appears in both.
    const confirmedAtCloseIds = loaded.players.filter(player => countsAsConfirmed(player) || (player.arrangedArrivalAt != null && player.rsvp === "in")).map(player => player.id);
    const snapshotPlayerIds = resolvedSnapshotPlayerIds([...rawSnapshotPlayerIds, ...confirmedAtCloseIds], claims);

    const playerRows = snapshotPlayerIds.length === 0 ? [] : await tx.select({
      id: matchPlayers.id,
      userId: matchPlayers.userId,
      rsvp: matchPlayers.rsvp,
      // Selected only so `selectNoShowCandidates` can exclude `host_added`. Without this the
      // exclusion compiles against a field that is never fetched.
      source: matchPlayers.source,
      checkedInAt: matchPlayers.checkedInAt,
      attendance: matchPlayers.attendance,
    }).from(matchPlayers).where(and(
      eq(matchPlayers.matchId, args.matchId),
      inArray(matchPlayers.id, snapshotPlayerIds),
    ));
    const outEvents = await tx.select({
      userId: events.userId,
      createdAt: events.createdAt,
    }).from(events).where(and(
      eq(events.matchId, args.matchId),
      eq(events.kind, "rsvp.out"),
    )).orderBy(asc(events.createdAt));
    const lastOutByUser = new Map<string, Date>();
    for (const event of outEvents) {
      if (event.userId) lastOutByUser.set(event.userId, event.createdAt);
    }
    const players = playerRows.map((player) => ({
      ...player,
      lastRsvpOutAt: player.userId ? lastOutByUser.get(player.userId) ?? null : null,
    }));
    const candidateIds = selectNoShowCandidates(snapshotPlayerIds, players, loaded.facts.kickoffAt);
    const marked = candidateIds.length === 0 ? [] : await tx.update(matchPlayers).set({
      attendance: "no_show",
      updatedAt: now,
    }).where(and(
      eq(matchPlayers.matchId, args.matchId),
      inArray(matchPlayers.id, candidateIds),
      eq(matchPlayers.attendance, "unknown"),
    )).returning({ id: matchPlayers.id, userId: matchPlayers.userId });

    for (const player of marked) {
      await recordEvent(tx, {
        kind: "attendance.no_show",
        matchId: args.matchId,
        userId: player.userId,
        payload: { playerId: player.id },
      });
    }
    const markedIds = marked.map((player) => player.id);
    const [match] = await tx.select({ hostId: matches.hostId }).from(matches)
      .where(eq(matches.id, args.matchId));
    let reviewHostId = match?.hostId ?? null;
    let transferredTo: string | null = null;
    if (match) {
      const hostWasMarked = marked.some((player) => player.userId === match.hostId);
      const [hostPlayer] = await tx.select({
        rsvp: matchPlayers.rsvp,
        isVerified: matchPlayers.isVerified,
        checkedInAt: matchPlayers.checkedInAt,
      }).from(matchPlayers).where(and(
        eq(matchPlayers.matchId, args.matchId),
        eq(matchPlayers.userId, match.hostId),
      ));
      const hostWasEverConfirmed = players.some((player) => player.userId === match.hostId) ||
        Boolean(hostPlayer?.checkedInAt);
      const hostIsCurrentlyConfirmed = Boolean(hostPlayer && countsAsConfirmed(hostPlayer));
      if (shouldTransferAtAttendanceClose({
        wasMarked: hostWasMarked,
        wasEverConfirmed: hostWasEverConfirmed,
        isCurrentlyConfirmed: hostIsCurrentlyConfirmed,
        checkedIn: hostPlayer?.checkedInAt !== null && hostPlayer !== undefined,
      })) {
        const checkedInCandidates = await tx.select({
          userId: matchPlayers.userId,
          rsvp: matchPlayers.rsvp,
          isVerified: matchPlayers.isVerified,
          rsvpAt: matchPlayers.rsvpAt,
          checkedInAt: matchPlayers.checkedInAt,
        }).from(matchPlayers).where(and(
          eq(matchPlayers.matchId, args.matchId),
          isNotNull(matchPlayers.checkedInAt),
        ));
        transferredTo = await transferHostLocked(tx, {
          matchId: args.matchId,
          currentHostId: match.hostId,
          candidates: checkedInCandidates,
          nomineeId: null,
          confirmedOnly: false,
          checkedInOnly: true,
          trigger: "no_show",
          now,
        });
        reviewHostId = transferredTo ?? match.hostId;
      }
    }
    if (reviewHostId && markedIds.length > 0) {
      await recordEvent(tx, {
        kind: "attendance.review_due",
        matchId: args.matchId,
        userId: reviewHostId,
        payload: { playerIds: markedIds },
      });
    }
    await recordEvent(tx, {
      kind: "attendance.close.adjudicated",
      matchId: args.matchId,
      payload: { markedPlayerIds: markedIds, snapshotSource },
    });
    return { markedIds, transferredTo, closed: true };
  });
  if (outcome.transferredTo) {
    await notifyHostTransferred(
      db,
      bestEffortApnsSender(),
      args.matchId,
      outcome.transferredTo,
      "the previous host did not check in",
    );
  }
  if (outcome.closed) {
    scheduleResultCardWarm(db, args.matchId);
    await maybeRevealRatingsEarly(db, args.matchId, args.now);
    await notifyRatingPrompt(db, bestEffortApnsSender(), args.matchId, "rate_now", args.now)
      .catch((error) => console.error("[rating] Attendance-close prompt failed", { matchId: args.matchId, error }));
  }
  return outcome.markedIds;
}

export async function vouchAttendance(
  db: Db,
  args: { matchId: string; playerId: string; reporterId: string; arrivedAt?: Date; now?: Date },
): Promise<VouchDecision> {
  const now = args.now ?? new Date();
  const outcome = await db.transaction(async (tx) => {
    const loaded = await loadMatchForUpdate(tx, args.matchId);
    const status = deriveStatus(loaded.facts, loaded.players, loaded.roles, now);
    const [match] = await tx.select().from(matches)
      .where(eq(matches.id, args.matchId));
    const [subject] = await tx.select({
      userId: matchPlayers.userId,
      squadId: matchPlayers.squadId,
      attendance: matchPlayers.attendance,
      checkedInAt: matchPlayers.checkedInAt,
      rsvp: matchPlayers.rsvp,
      isVerified: matchPlayers.isVerified,
      firstCommittedAt: matchPlayers.firstCommittedAt, arrangedArrivalAt: matchPlayers.arrangedArrivalAt, addedAfterFullTimeAt: matchPlayers.addedAfterFullTimeAt,
    }).from(matchPlayers).where(and(
      eq(matchPlayers.matchId, args.matchId),
      eq(matchPlayers.id, args.playerId),
    ));
    if (!match || !subject) {
      throw new ApiError("not_found", "Player not found");
    }
    const undoRows = await tx.select({ payload: events.payload }).from(events).where(and(
      eq(events.matchId, args.matchId),
      eq(events.kind, "attendance.vouch_undone"),
    ));
    if (match.hostId !== args.reporterId && undoRows.some((event) => {
      const undo = attendanceVouchUndo(event.payload);
      return undo?.playerId === args.playerId && undo.byHost;
    })) {
      throw new ApiError("forbidden", "The host finalized this attendance decision");
    }
    const [reporter] = await tx.select({
      checkedInAt: matchPlayers.checkedInAt,
      attendance: matchPlayers.attendance,
      squadId: matchPlayers.squadId,
    })
      .from(matchPlayers).where(and(
        eq(matchPlayers.matchId, args.matchId),
        eq(matchPlayers.userId, args.reporterId),
      ));
    const authority = await loadSquadMatchAuthority(tx, match, args.reporterId, now);
    const controlsSubject = authority.canManageRoster && (match.awaySquadId === null || controlledRosterSquadIds(match, authority).includes(subject.squadId ?? match.squadId));
    const decision = decideVouch({
      status,
      isHost: controlsSubject,
      isSelf: subject.userId === args.reporterId,
      isTeammate: controlsSubject || (subject.squadId ?? match.squadId) === (reporter?.squadId ?? match.squadId),
      reporterAttended: reporter !== undefined && reporter.checkedInAt !== null,
      hasVerifiedCheckIn: await hasLocationVerifiedCheckIn(tx, args.matchId),
      subjectAttendance: subject.attendance,
      subjectConfirmed: (subject.rsvp === "in" || subject.rsvp === "conditional") && subject.isVerified,
    });
    if (decision === "already_resolved") return { decision, newRateeUserId: null };

    const arrivedAt = args.arrivedAt ?? defaultVouchArrival(subject, match.kickoffAt, now);
    if (!validVouchArrival(match, arrivedAt, now)) throw new ApiError('validation_failed', 'Choose an arrival from one hour before kickoff to now, no later than full time plus grace');
    const inserted = subject.userId ? await tx.insert(attendanceReports).values({
      matchId: args.matchId,
      subjectId: subject.userId,
      reporterId: args.reporterId,
      kind: "vouch",
      createdAt: now,
    }).onConflictDoUpdate({
      target: [attendanceReports.matchId, attendanceReports.subjectId, attendanceReports.reporterId],
      set: { kind: "vouch", createdAt: now },
    }).returning({ id: attendanceReports.id }) : [{ id: args.playerId }];
    const updated = await tx.update(matchPlayers).set({ attendance: arrivalAttendance(subject, loaded.facts.kickoffAt, arrivedAt), checkedInAt: arrivedAt, updatedAt: now }).where(and(
      eq(matchPlayers.matchId, args.matchId),
      eq(matchPlayers.id, args.playerId),
      inArray(matchPlayers.attendance, ["no_show", "unknown"]),
    )).returning({ id: matchPlayers.id });
    if (inserted.length > 0) {
      await recordEvent(tx, {
        kind: "attendance.vouched",
        matchId: args.matchId,
        userId: subject.userId,
        payload: { playerId: args.playerId, reporterId: args.reporterId, arrivedAt: arrivedAt.toISOString() },
        createdAt: now,
      });
    }
    await refreshProvisionalAutomaticLineup(tx, args.matchId, now);
    return { decision, newRateeUserId: updated.length > 0 && !attended(subject) ? subject.userId : null };
  });
  scheduleResultCardWarm(db, args.matchId);
  await revealAfterAttendanceRepair(db, args.matchId, now);
  // #383: both live vouches and post-close repairs can introduce a rating candidate.
  // Resolve after commit/reveal checks; corrections, retries and undo never introduce one.
  if (outcome.newRateeUserId) {
    try {
      await notifyNewPlayerToRate(db, bestEffortApnsSender(), args.matchId, outcome.newRateeUserId, args.now);
    } catch (error) {
      console.error("[push] New player to rate failed", { matchId: args.matchId, error });
    }
  }
  return outcome.decision;
}

export async function undoAttendanceVouch(
  db: Db,
  args: { matchId: string; playerId: string; reporterId: string; now?: Date },
): Promise<"undone" | "already_resolved"> {
  const now = args.now ?? new Date();
  const outcome = await db.transaction<"undone" | "already_resolved">(async (tx) => {
    const loaded = await loadMatchForUpdate(tx, args.matchId);
    const status = deriveStatus(loaded.facts, loaded.players, loaded.roles, now);
    if (status === "settled") throw new ApiError("rsvp_closed", "Attendance review has closed");
    if (status !== "completed") throw new ApiError("rsvp_closed", "Attendance review is not open");

    const [match] = await tx.select({ hostId: matches.hostId }).from(matches)
      .where(eq(matches.id, args.matchId));
    const [subject] = await tx.select({
      userId: matchPlayers.userId,
      attendance: matchPlayers.attendance,
    }).from(matchPlayers).where(and(
      eq(matchPlayers.matchId, args.matchId),
      eq(matchPlayers.id, args.playerId),
    ));
    if (!match || !subject?.userId) throw new ApiError("not_found", "Player not found");

    const [vouch] = await tx.select({ reporterId: attendanceReports.reporterId })
      .from(attendanceReports).where(and(
        eq(attendanceReports.matchId, args.matchId),
        eq(attendanceReports.subjectId, subject.userId),
        eq(attendanceReports.kind, "vouch"),
      )).orderBy(desc(attendanceReports.createdAt));
    if (!vouch || (match.hostId !== args.reporterId && vouch.reporterId !== args.reporterId)) {
      throw new ApiError("forbidden", "Only the host or the person who vouched may undo it");
    }
    if (subject.attendance !== "present" && subject.attendance !== "late") return "already_resolved";

    await tx.update(matchPlayers).set({ attendance: "no_show", checkedInAt: null, updatedAt: now }).where(and(
      eq(matchPlayers.matchId, args.matchId),
      eq(matchPlayers.id, args.playerId),
      inArray(matchPlayers.attendance, ["present", "late"]),
    ));
    await tx.delete(attendanceReports).where(and(
      eq(attendanceReports.matchId, args.matchId),
      eq(attendanceReports.subjectId, subject.userId),
      eq(attendanceReports.kind, "vouch"),
    ));
    await recordEvent(tx, {
      kind: "attendance.vouch_undone",
      matchId: args.matchId,
      userId: subject.userId,
      createdAt: now,
      payload: {
        playerId: args.playerId,
        reporterId: args.reporterId,
        originalReporterId: vouch.reporterId,
        byHost: match.hostId === args.reporterId,
      },
    });
    await refreshProvisionalAutomaticLineup(tx, args.matchId, now);
    return "undone";
  });
  if (outcome === "undone") scheduleResultCardWarm(db, args.matchId);
  return outcome;
}


export async function correctVouchedArrival(db: Db, args: {
  matchId: string; playerId: string; reporterId: string; arrivedAt: Date; now?: Date;
}): Promise<void> {
  const now = args.now ?? new Date();
  await db.transaction(async tx => {
    const loaded = await loadMatchForUpdate(tx, args.matchId);
    const status = deriveStatus(loaded.facts, loaded.players, loaded.roles, now);
    if (status !== 'live' && status !== 'completed') throw new ApiError('rsvp_closed', 'Attendance review has closed');
    const [match] = await tx.select().from(matches).where(eq(matches.id, args.matchId));
    const [subject] = await tx.select().from(matchPlayers).where(and(eq(matchPlayers.matchId, args.matchId), eq(matchPlayers.id, args.playerId)));
    if (!match || !subject) throw new ApiError('not_found', 'Player not found');
    const authority = await loadSquadMatchAuthority(tx, match, args.reporterId, now);
    if (!authority.canManageRoster || (match.awaySquadId !== null && !controlledRosterSquadIds(match, authority).includes(subject.squadId ?? match.squadId))) {
      throw new ApiError('forbidden', 'Only a controller for this side can correct an arrival time');
    }
    const history = await tx.select().from(events).where(and(eq(events.matchId, args.matchId),
      inArray(events.kind, ['attendance.vouched', 'attendance.vouch_undone', 'attendance.present', 'attendance.late'])))
      .orderBy(desc(events.createdAt), desc(events.id));
    const source = history.find(event => event.kind === 'attendance.present' || event.kind === 'attendance.late'
      ? subject.userId !== null && event.userId === subject.userId
      : (event.payload as { playerId?: string } | null)?.playerId === subject.id);
    if (source?.kind !== 'attendance.vouched' || (subject.attendance !== 'present' && subject.attendance !== 'late')) {
      throw new ApiError('forbidden', 'Only a vouched arrival time can be corrected; self check-ins cannot be edited');
    }
    if (!validVouchArrival(match, args.arrivedAt, now)) throw new ApiError('validation_failed', 'Choose an arrival from one hour before kickoff to now, no later than full time plus grace');
    if (subject.checkedInAt?.getTime() === args.arrivedAt.getTime()) return;
    await tx.update(matchPlayers).set({ checkedInAt: args.arrivedAt,
      attendance: arrivalAttendance(subject, match.kickoffAt, args.arrivedAt), updatedAt: now }).where(eq(matchPlayers.id, subject.id));
    await recordEvent(tx, { kind: 'attendance.vouch_time_corrected', matchId: args.matchId, userId: subject.userId, createdAt: now,
      payload: { playerId: subject.id, reporterId: args.reporterId, arrivedAt: args.arrivedAt.toISOString(),
        previousArrivedAt: subject.checkedInAt?.toISOString() ?? null, originalReporterId: (source.payload as { reporterId?: string } | null)?.reporterId ?? null } });
    await recomputeLatenessInTransaction(tx, { matchId: args.matchId, actorId: args.reporterId, reason: 'Corrected vouched arrival time', now });
  });
  scheduleResultCardWarm(db, args.matchId);
}
