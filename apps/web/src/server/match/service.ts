import { and, asc, eq, ne } from "drizzle-orm";
import {
  getDb,
  matchPlayers,
  matchRoles,
  matches,
  profiles,
  squads,
  users,
  venues,
} from "@campus-ball/db";
import type { Db } from "@campus-ball/db";
import type {
  ClaimRoleInput,
  CreateMatchInput,
  MatchDetail,
  MatchPlayer,
  MatchRole,
  MatchSummary,
  PlayerSummary,
} from "@campus-ball/shared";
import {
  expectedTurnout,
  type MatchOutcome,
} from "@campus-ball/shared/reliability";
import { latestSchedulableEnd, remindersAreSchedulable } from "@campus-ball/shared/reminders";
import { ApiError } from "../errors";
import { qstashClientFromEnv } from "../qstash/client";
import { excludeDemoMatches } from "../demo-match/config";
import { legacySquadId } from "../squad/service";
import { scheduleMatchReminders } from "../qstash/service";
import { loadHistories, toPlayerSummary } from "../player/service";
import { loadMatchForUpdate, recordEvent } from "./repository";
import { applyStatusTransition } from "./transition";
import {
  countsAsConfirmed,
  deriveStatus,
  guestsPendingCount,
} from "./state";

type PlayerView = {
  matchPlayer: typeof matchPlayers.$inferSelect;
  userName: string | null;
  userImage: string | null;
  profile: typeof profiles.$inferSelect | null;
};

export type MatchService = {
  list(userId: string): Promise<MatchSummary[]>;
  get(matchId: string, userId: string): Promise<MatchDetail>;
  /** CB-32: the same match, addressed by the slug a shared link carries. */
  getBySlug(slug: string, userId: string): Promise<MatchDetail>;
  create(input: CreateMatchInput, userId: string): Promise<MatchDetail>;
  publish(matchId: string, userId: string): Promise<MatchDetail>;
  claimRole(matchId: string, input: ClaimRoleInput, userId: string): Promise<MatchDetail>;
  releaseRole(matchId: string, input: ClaimRoleInput, userId: string): Promise<MatchDetail>;
};

/**
 * Both ends of the window a match can be created in.
 *
 * **The far end was missing and it returned a 500 instead of a message.** Reminders are
 * mandatory, so `create` deletes the match and rethrows when scheduling fails — and QStash
 * refuses to hold a message longer than seven days. `attendance_close` is scheduled at
 * kickoff *plus the duration*, so a kickoff seven days out breaches the limit by the length
 * of the match. The web form defaulted to exactly seven days, which made the default path
 * the failing path, and the host was told "Something went wrong on the match server".
 *
 * Checked against the match's **end** rather than its kickoff, because the end is what
 * breaches: a guard written against kickoff alone would admit a match whose closing job
 * cannot be registered, which is the original bug with a smaller number.
 *
 * A `validation_failed` with a date in it, rather than an unhandled throw — the caller can
 * act on the first and can only stare at the second.
 */
export function assertCreateTiming(kickoffAt: Date, now: Date, durationMin: number): void {
  if (kickoffAt <= now) {
    throw new ApiError("validation_failed", "Kickoff must be in the future");
  }
  const endsAt = new Date(kickoffAt.getTime() + durationMin * 60_000);
  if (!remindersAreSchedulable(endsAt, now)) {
    throw new ApiError(
      "validation_failed",
      `Reminders can only be scheduled up to 7 days ahead, and this match ends after that. Pick a kickoff before ${latestSchedulableEnd(now).toISOString().slice(0, 10)}.`,
    );
  }
}

export function assertPublishAllowed(args: {
  isHost: boolean;
  status: string;
  kickoffAt: Date;
  now: Date;
}): "publish" | "already_published" {
  if (!args.isHost) throw new ApiError("not_found", "Match not found");
  if (args.status !== "draft") return "already_published";
  if (args.kickoffAt <= args.now) {
    throw new ApiError("rsvp_closed", "A match cannot be published after kickoff");
  }
  return "publish";
}

function isConfirmed(rsvp: string, isVerified: boolean): boolean {
  return isVerified && (rsvp === "in" || rsvp === "conditional");
}

function playerSummary(
  view: PlayerView,
  histories: ReadonlyMap<string, MatchOutcome[]>,
): PlayerSummary | null {
  return toPlayerSummary({
    userId: view.matchPlayer.userId,
    userName: view.userName,
    userImage: view.userImage,
    profile: view.profile,
  }, histories);
}

function toMatchPlayer(
  view: PlayerView,
  summary: PlayerSummary | null,
): MatchPlayer {
  const row = view.matchPlayer;
  return {
    id: row.id,
    userId: row.userId,
    displayName: summary?.displayName ?? row.guestName ?? "Guest",
    avatarUrl: summary?.avatarUrl ?? null,
    rsvp: row.rsvp,
    rsvpAt: row.rsvpAt.toISOString(),
    source: row.source,
    isVerified: row.isVerified,
    checkedInAt: row.checkedInAt?.toISOString() ?? null,
    attendance: row.attendance,
    team: row.team,
    badge: summary?.badge ?? "new",
  };
}

function toRole(
  row: typeof matchRoles.$inferSelect,
  claimantName: string | null,
): MatchRole {
  return {
    kind: row.kind,
    isRequired: row.isRequired,
    claimedBy: row.claimedBy
      ? { id: row.claimedBy, displayName: claimantName ?? "Player" }
      : null,
  };
}

async function loadDetail(
  db: Db,
  matchId: string,
  userId: string,
  now = new Date(),
): Promise<MatchDetail> {
  const [base] = await db
    // `innerJoin` on squads rather than `leftJoin`: `matches.squad_id` is non-null and
    // foreign-keyed since migration 0001, so a match with no squad row cannot exist. A left
    // join would compile, hand back a null name, and force a fallback that quietly invents
    // a label for a state the database forbids.
    .select({ match: matches, venue: venues, squad: squads })
    .from(matches)
    .innerJoin(venues, eq(venues.id, matches.venueId))
    .innerJoin(squads, eq(squads.id, matches.squadId))
    .where(eq(matches.id, matchId));
  if (!base) throw new ApiError("not_found", "Match not found");
  if (base.match.status === "draft" && base.match.hostId !== userId) {
    throw new ApiError("not_found", "Match not found");
  }

  const playerRows = await db
    .select({ matchPlayer: matchPlayers, userName: users.name, userImage: users.image, profile: profiles })
    .from(matchPlayers)
    .leftJoin(users, eq(users.id, matchPlayers.userId))
    .leftJoin(profiles, eq(profiles.userId, matchPlayers.userId))
    .where(eq(matchPlayers.matchId, matchId))
    .orderBy(asc(matchPlayers.rsvpAt));

  const userIds = playerRows.flatMap((row) => row.matchPlayer.userId ? [row.matchPlayer.userId] : []);
  const histories = await loadHistories(db, userIds, now);
  const summaries = new Map<string, PlayerSummary>();
  for (const view of playerRows) {
    const summary = playerSummary(view, histories);
    if (summary) summaries.set(summary.id, summary);
  }
  const players = playerRows.map((view) =>
    toMatchPlayer(view, view.matchPlayer.userId ? summaries.get(view.matchPlayer.userId) ?? null : null),
  );

  const roleRows = await db
    .select({ role: matchRoles, userName: users.name, profileName: profiles.displayName })
    .from(matchRoles)
    .leftJoin(users, eq(users.id, matchRoles.claimedBy))
    .leftJoin(profiles, eq(profiles.userId, matchRoles.claimedBy))
    .where(eq(matchRoles.matchId, matchId));
  const roles = roleRows.map((row) => toRole(row.role, row.profileName ?? row.userName));

  const facts = {
    publishedAt: base.match.status === "draft" ? null : base.match.createdAt,
    cancelledAt: base.match.cancelledAt,
    lockedAt: base.match.lockedAt,
    kickoffAt: base.match.kickoffAt,
    durationMin: base.match.durationMin,
    minPlayers: base.match.minPlayers,
    maxPlayers: base.match.maxPlayers,
    ratingsRevealedAt: base.match.ratingsRevealedAt,
  };
  const status = deriveStatus(facts, players, roles.map((role) => ({
    kind: role.kind,
    isRequired: role.isRequired,
    claimedBy: role.claimedBy?.id ?? null,
  })), now);
  const confirmedPlayers = players.filter((player) => isConfirmed(player.rsvp, player.isVerified));
  const hasHistoricalRate = confirmedPlayers.some((player) => {
    if (!player.userId) return false;
    const rate = summaries.get(player.userId)?.showRate;
    return rate !== null && rate !== undefined;
  });
  const rates = hasHistoricalRate
    ? confirmedPlayers.map((player) => {
        if (!player.userId) return 0.8;
        return summaries.get(player.userId)?.showRate ?? 0.8;
      })
    : [];
  const viewerPlayer = players.find((player) => player.userId === userId);
  const checkinOpens = new Date(base.match.kickoffAt.getTime() - 30 * 60_000);
  const checkinCloses = new Date(base.match.kickoffAt.getTime() + base.match.durationMin * 60_000);
  const canCheckInStatus = !["draft", "completed", "settled", "cancelled"].includes(status);

  return {
    id: base.match.id,
    slug: base.match.slug,
    status,
    squad: { id: base.squad.id, name: base.squad.name },
    hostId: base.match.hostId,
    venue: {
      id: base.venue.id,
      name: base.venue.name,
      area: base.venue.area,
      lat: base.venue.lat,
      lng: base.venue.lng,
      checkinRadiusM: base.venue.checkinRadiusM,
    },
    kickoffAt: base.match.kickoffAt.toISOString(),
    durationMin: base.match.durationMin,
    minPlayers: base.match.minPlayers,
    maxPlayers: base.match.maxPlayers,
    lockedAt: base.match.lockedAt?.toISOString() ?? null,
    teamMode: base.match.teamMode,
    notes: base.match.notes,
    counts: {
      confirmed: confirmedPlayers.length,
      guestsPending: guestsPendingCount(players),
      expectedTurnout: rates.length === 0 ? null : expectedTurnout(rates),
      checkedIn: players.filter((player) => player.checkedInAt !== null).length,
    },
    players,
    roles,
    viewer: {
      isHost: base.match.hostId === userId,
      rsvp: viewerPlayer?.rsvp ?? null,
      canCheckIn:
        canCheckInStatus &&
        Boolean(viewerPlayer && isConfirmed(viewerPlayer.rsvp, viewerPlayer.isVerified)) &&
        viewerPlayer?.checkedInAt === null &&
        now >= checkinOpens &&
        now < checkinCloses,
      hasCheckedIn: viewerPlayer?.checkedInAt !== null && viewerPlayer !== undefined,
      canRate: false,
    },
  };
}

function summary(detail: MatchDetail): MatchSummary {
  return {
    id: detail.id,
    slug: detail.slug,
    status: detail.status,
    squad: detail.squad,
    hostId: detail.hostId,
    venue: detail.venue,
    kickoffAt: detail.kickoffAt,
    durationMin: detail.durationMin,
    minPlayers: detail.minPlayers,
    maxPlayers: detail.maxPlayers,
    lockedAt: detail.lockedAt,
    teamMode: detail.teamMode,
    notes: detail.notes,
    counts: detail.counts,
    viewer: detail.viewer,
  };
}

async function roleWrite(
  db: Db,
  args: { matchId: string; kind: ClaimRoleInput["kind"]; userId: string; action: "claim" | "release" },
): Promise<void> {
  await db.transaction(async (tx) => {
    const before = await loadMatchForUpdate(tx, args.matchId);
    const now = new Date();
    const statusBefore = deriveStatus(before.facts, before.players, before.roles, now);
    if (statusBefore === "draft") {
      throw new ApiError("rsvp_closed", "Publish the match before changing roles");
    }
    if (statusBefore === "cancelled") {
      throw new ApiError("match_cancelled", "This match was cancelled");
    }
    if (statusBefore === "completed" || statusBefore === "settled") {
      throw new ApiError("rsvp_closed", "Match roles are closed");
    }
    const role = before.roles.find((candidate) => candidate.kind === args.kind);
    if (!role) throw new ApiError("not_found", "Role not found");

    if (args.action === "claim") {
      if (role.claimedBy) throw new ApiError("role_already_claimed", "Role is already claimed");
      const player = before.players.find(
        (candidate) => candidate.userId === args.userId && countsAsConfirmed(candidate),
      );
      if (!player) throw new ApiError("forbidden", "RSVP before claiming a role");
      await tx.update(matchRoles).set({ claimedBy: args.userId, claimedAt: now }).where(
        and(eq(matchRoles.matchId, args.matchId), eq(matchRoles.kind, args.kind)),
      );
    } else {
      if (role.claimedBy !== args.userId) {
        throw new ApiError("forbidden", "Only the claimant can release this role");
      }
      await tx.update(matchRoles).set({ claimedBy: null, claimedAt: null }).where(
        and(eq(matchRoles.matchId, args.matchId), eq(matchRoles.kind, args.kind)),
      );
    }

    const after = await loadMatchForUpdate(tx, args.matchId);
    const statusAfter = deriveStatus(after.facts, after.players, after.roles, now);
    await applyStatusTransition(tx, {
      matchId: args.matchId,
      statusBefore,
      lockedAtBefore: before.facts.lockedAt,
      statusAfter,
      after,
      now,
    });
    await recordEvent(tx, {
      kind: `role.${args.action === "claim" ? "claimed" : "released"}`,
      matchId: args.matchId,
      userId: args.userId,
      payload: { kind: args.kind },
    });
  });
}

export function createMatchService(db: Db = getDb()): MatchService {
  return {
    async list(userId) {
      const rows = await db
        .select({ id: matches.id, hostId: matches.hostId })
        .from(matches)
        .where(ne(matches.status, "draft"))
        .orderBy(asc(matches.kickoffAt));
      const hostedDrafts = await db
        .select({ id: matches.id })
        .from(matches)
        .where(and(eq(matches.status, "draft"), eq(matches.hostId, userId)))
        .orderBy(asc(matches.kickoffAt));
      const visibleRows = excludeDemoMatches(rows);
      return Promise.all([...hostedDrafts, ...visibleRows]
        .map(async (row) => summary(await loadDetail(db, row.id, userId))));
    },

    get(matchId, userId) {
      return loadDetail(db, matchId, userId);
    },

    /**
     * **Resolves the slug to an id and then reuses `loadDetail`**, rather than growing a
     * second loader that takes either. One code path builds a `MatchDetail`, so the
     * visibility rule, the counts and the viewer block cannot drift between the two ways in —
     * which is the drift this repo has spent the week removing everywhere else.
     *
     * A slug that matches nothing answers `not_found` from here; a draft the viewer does not
     * host answers `not_found` from `loadDetail`. Same code either way, deliberately: telling
     * somebody a match exists but is not theirs to see is information the public poster is
     * built to withhold.
     */
    async getBySlug(slug, userId) {
      const [match] = await db
        .select({ id: matches.id })
        .from(matches)
        .where(eq(matches.slug, slug));
      if (!match) throw new ApiError("not_found", "Match not found");
      return loadDetail(db, match.id, userId);
    },

    async create(input, userId) {
      if (input.maxPlayers !== null && input.maxPlayers < input.minPlayers) {
        throw new ApiError("validation_failed", "Maximum players cannot be below the lock threshold");
      }
      const kickoffAt = new Date(input.kickoffAt);
      assertCreateTiming(kickoffAt, new Date(), input.durationMin);
      const [venue] = await db.select({ id: venues.id }).from(venues).where(
        and(eq(venues.id, input.venueId), eq(venues.isActive, true)),
      );
      if (!venue) throw new ApiError("validation_failed", "Venue is not available");
      /**
       * Resolved before anything is written, because it throws when the reminder
       * transport is misconfigured and it used to be called *after* the transaction
       * committed — outside the try/catch below that deletes a half-made match.
       *
       * That cost real rows. On 2026-08-15 `QSTASH_TOKEN` was unset in production, so
       * two matches were committed, the config assertion threw on the next line, no
       * cleanup ran, and the host was told creation had failed while both matches sat
       * in the database. Reminders are mandatory, so refusing is right; refusing after
       * writing is not.
       */
      const qstash = qstashClientFromEnv();
      // Resolved before the transaction for the same reason as `qstashClientFromEnv` above:
      // it can fail, and a failure after the write leaves a match behind. CV-22 cost two
      // real rows to that ordering.
      const squadId = await legacySquadId(db);
      const id = crypto.randomUUID();
      await db.transaction(async (tx) => {
        await tx.insert(matches).values({
          id,
          slug: crypto.randomUUID().replaceAll("-", "").slice(0, 12),
          squadId,
          hostId: userId,
          venueId: input.venueId,
          kickoffAt,
          durationMin: input.durationMin,
          minPlayers: input.minPlayers,
          maxPlayers: input.maxPlayers,
          teamMode: input.teamMode,
          notes: input.notes,
          // Calling a ball is the publish action. Keep draft support for legacy rows and
          // a possible future save-for-later flow, but never create an unreachable draft
          // through today's one-step API.
          status: "filling",
        });
        await tx.insert(matchPlayers).values({
          matchId: id,
          userId,
          rsvp: "in",
          source: "app",
          isVerified: true,
        });
        if (input.requiredRoles.length > 0) {
          await tx.insert(matchRoles).values(
            [...new Set(input.requiredRoles)].map((kind) => ({ matchId: id, kind, isRequired: true })),
          );
        }
        await recordEvent(tx, { kind: "match.created", matchId: id, userId });
        await recordEvent(tx, {
          kind: "rsvp.in",
          matchId: id,
          userId,
          payload: { requested: "in", granted: "in", reason: "host_created_match" },
        });
        await recordEvent(tx, { kind: "match.published", matchId: id, userId });
      });
      if (qstash) {
        try {
          await scheduleMatchReminders(db, qstash, {
            matchId: id,
            kickoffAt,
            durationMin: input.durationMin,
          });
        } catch (error) {
          // Creating a match is one user action. Do not leave an unusable match behind
          // when its mandatory reminder pair could not be registered.
          await db.delete(matches).where(eq(matches.id, id));
          throw error;
        }
      }
      return loadDetail(db, id, userId);
    },

    async publish(matchId, userId) {
      await db.transaction(async (tx) => {
        const loaded = await loadMatchForUpdate(tx, matchId);
        const [match] = await tx.select().from(matches).where(eq(matches.id, matchId));
        if (!match) throw new ApiError("not_found", "Match not found");
        const now = new Date();
        const decision = assertPublishAllowed({
          isHost: match.hostId === userId,
          status: match.status,
          kickoffAt: loaded.facts.kickoffAt,
          now,
        });
        if (decision === "already_published") return;
        await tx.update(matches).set({ status: "filling", updatedAt: now })
          .where(eq(matches.id, matchId));
        await recordEvent(tx, { kind: "match.published", matchId, userId });
      });
      return loadDetail(db, matchId, userId);
    },

    async claimRole(matchId, input, userId) {
      await roleWrite(db, { matchId, kind: input.kind, userId, action: "claim" });
      return loadDetail(db, matchId, userId);
    },

    async releaseRole(matchId, input, userId) {
      await roleWrite(db, { matchId, kind: input.kind, userId, action: "release" });
      return loadDetail(db, matchId, userId);
    },
  };
}
