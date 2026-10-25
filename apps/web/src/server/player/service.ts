import { and, asc, desc, eq, ilike, inArray, isNull, ne, or, sql } from "drizzle-orm";
import {
  accounts,
  events,
  getDb,
  matchMvpAwards,
  matchPlayers,
  matches,
  profiles,
  squadMembers,
  userBlocks,
  users,
  type Db,
} from "@campus-ball/db";
import type {
  AppMode,
  MyProfile,
  PlayerSummary,
  Position,
  ProfileVisibility,
  SocialPlatform,
  UpdateProfileInput,
} from "@campus-ball/shared";
import { displayRating } from "@campus-ball/shared/rating";
import { PROVISIONAL_MATCHES } from "@campus-ball/shared";
import {
  punctualityMinutes,
  reliabilityBadge,
  showRate,
  type MatchOutcome,
} from "@campus-ball/shared/reliability";
import { DEMO_HOST_ID, excludeDemoMatches, isDemoHost } from "../demo-match/config";
import { ApiError } from "../errors";
import { normalizedSnapHandle } from "../match/guest";
import { matchEndsAt } from "../match/state";
import { acceptableName } from "../moderation/name-filter";
import { profileVisibleTo } from "./visibility";
import { dayRatingProfiles } from '@campus-ball/db';
import { dayRatingVisible, hasDayRatingColumn } from '../profile/day-rating';
import { loadRecruiting, type RecruitingView } from '../profile/recruiting';
import { createReferralService } from '../referrals/service';
import { foundingMemberEligible } from '../profile/founding-member';

export type PlayerProfileView = {
  userId: string | null;
  userName: string | null;
  userImage: string | null;
  profile: typeof profiles.$inferSelect | null;
};

export type PlayerHistoryRow = {
  firstCommittedAt?: Date | null;
  arrangedArrivalAt?: Date | null;
  addedAfterFullTimeAt?: Date | null;
  userId: string | null;
  attendance: typeof matchPlayers.$inferSelect.attendance;
  checkedInAt: Date | null;
  kickoffAt: Date;
  durationMin: number;
  hostId: string;
};

function historyFor(
  userId: string,
  histories: ReadonlyMap<string, MatchOutcome[]>,
): MatchOutcome[] {
  return histories.get(userId) ?? [];
}

export function toPlayerSummary(
  view: PlayerProfileView,
  histories: ReadonlyMap<string, MatchOutcome[]>,
  supportsSocialPlatform = true,
  mvpAwards = 0,
  recruiting?: RecruitingView,
): PlayerSummary | null {
  const userId = view.userId;
  if (!userId) return null;
  if (view.profile?.suspendedAt) return null;
  const history = historyFor(userId, histories);
  const rate = history.length === 0 ? null : showRate(history);
  const matchesPlayed = Math.max(view.profile?.matchesPlayed ?? 0, history.length);
  const socialPlatform = view.profile?.socialPlatform ?? "snapchat";

  return {
    id: userId,
    displayName: view.profile?.displayName ?? view.userName ?? "Player",
    nickname: view.profile?.nickname ?? null,
    avatarUrl: view.userImage,
    snapHandle: !supportsSocialPlatform && socialPlatform !== "snapchat"
      ? null
      : view.profile?.snapHandle ?? null,
    socialPlatform: supportsSocialPlatform ? socialPlatform : "snapchat",
    positions: view.profile?.positions ?? [],
    jerseyNo: view.profile?.jerseyNo ?? null,
    rating: view.profile ? displayRating(recruiting?.rating ?? view.profile.rating) : null,
    ...(recruiting ? { displayedBadge: recruiting.displayedBadge } : {}),
    isProvisional: matchesPlayed < PROVISIONAL_MATCHES,
    matchesPlayed,
    mvpAwards,
    badge: reliabilityBadge(rate ?? 0.8, matchesPlayed),
    showRate: rate,
    punctualityMinutes: punctualityMinutes(history),
    isFoundingMember: isFoundingMember(view.profile?.createdAt ?? null),
    ogBadgeRevealedAt: view.profile?.ogBadgeRevealedAt?.toISOString() ?? null,
  };
}

/**
 * Whether a profile predates the founding-member cutoff — CV-110.
 *
 * **Strictly before.** A cutoff of "end of September" means someone who signed up during
 * September qualifies and someone who signed up in October does not; an inclusive comparison at
 * the exact instant is a coin-flip nobody can predict, so the boundary is stated once here.
 *
 * **No cutoff configured means nobody qualifies.** The alternative — treating an unset value as
 * "everybody" — would light the badge across the whole app the moment the feature deployed and
 * before anyone chose a date, which is a claim about people rather than a missing feature.
 */
export function isFoundingMember(createdAt: Date | null): boolean {
  return foundingMemberEligible(createdAt);
}

export function toPlayerSummaries(
  views: readonly PlayerProfileView[],
  histories: ReadonlyMap<string, MatchOutcome[]>,
  supportsSocialPlatform = true,
  mvpAwards: ReadonlyMap<string, number> = new Map(),
  recruiting: ReadonlyMap<string, RecruitingView> = new Map(),
): PlayerSummary[] {
  return views.flatMap((view) => {
    if (isDemoHost(view.userId)) return [];
    const summary = toPlayerSummary(
      view,
      histories,
      supportsSocialPlatform,
      view.userId ? mvpAwards.get(view.userId) ?? 0 : 0,
      view.userId ? recruiting.get(view.userId) : undefined,
    );
    return summary ? [summary] : [];
  });
}

export function historiesFromRows(
  rows: readonly PlayerHistoryRow[],
  now: Date,
): Map<string, MatchOutcome[]> {
  const result = new Map<string, MatchOutcome[]>();

  for (const row of excludeDemoMatches(rows)) {
    if (!row.userId || row.attendance === "unknown") continue;
    if (matchEndsAt(row) > now) continue;
    const history = result.get(row.userId) ?? [];
    history.push({
      kickoffAt: row.kickoffAt,
      attendance: row.attendance,
      checkedInAt: row.checkedInAt,
      firstCommittedAt: row.firstCommittedAt, arrangedArrivalAt: row.arrangedArrivalAt, addedAfterFullTimeAt: row.addedAfterFullTimeAt,
    });
    result.set(row.userId, history);
  }

  return result;
}

export function assertVisiblePlayerId(playerId: string): void {
  if (isDemoHost(playerId)) throw new ApiError("not_found", "Player not found");
}

export async function loadHistories(
  db: Db,
  userIds: string[],
  now: Date,
): Promise<Map<string, MatchOutcome[]>> {
  if (userIds.length === 0) return new Map();

  const rows = await db
    .select({
      userId: matchPlayers.userId,
      attendance: matchPlayers.attendance,
      checkedInAt: matchPlayers.checkedInAt,
      firstCommittedAt: matchPlayers.firstCommittedAt, arrangedArrivalAt: matchPlayers.arrangedArrivalAt, addedAfterFullTimeAt: matchPlayers.addedAfterFullTimeAt,
      kickoffAt: matches.kickoffAt,
      durationMin: matches.durationMin,
      endedAt: matches.endedAt,
      hostId: matches.hostId,
    })
    .from(matchPlayers)
    .innerJoin(matches, eq(matches.id, matchPlayers.matchId))
    .where(
      and(
        inArray(matchPlayers.userId, userIds),
        isNull(matches.cancelledAt),
        ne(matchPlayers.attendance, "unknown"),
      ),
    )
    .orderBy(desc(matches.kickoffAt));

  return historiesFromRows(rows, now);
}

export async function loadMvpAwardCounts(
  db: Db,
  userIds: string[],
): Promise<Map<string, number>> {
  if (userIds.length === 0) return new Map();
  const rows = await db.select({
    userId: matchPlayers.userId,
    count: sql<number>`count(*)::int`,
  }).from(matchMvpAwards)
    .innerJoin(matchPlayers, eq(matchPlayers.id, matchMvpAwards.candidateMatchPlayerId))
    .innerJoin(matches, eq(matches.id, matchMvpAwards.matchId))
    .where(and(inArray(matchPlayers.userId, userIds), isNull(matches.cancelledAt)))
    .groupBy(matchPlayers.userId);
  return new Map(rows.flatMap((row) => row.userId ? [[row.userId, row.count] as const] : []));
}

/**
 * The columns a person may change about themselves — CB-31.
 *
 * Narrower than `profiles` by design. `rating`, `matchesPlayed` and `claimedShadowAt` are
 * derived from what happened and are the numbers the whole assurance model rests on; a write
 * path that could reach them from a settings screen is the one bug in this file worth being
 * afraid of. Naming the four here rather than spreading the input means the schema is the
 * boundary and not a convention.
 */
type ProfilePatch = {
  appMode?: AppMode;
  displayName?: string;
  nickname?: string | null;
  snapHandle?: string | null;
  socialPlatform?: SocialPlatform | null;
  positions?: Position[];
  jerseyNo?: number | null;
  matchNotificationsEnabled?: boolean;
  matchCallsNotificationsEnabled?: boolean;
  checkInNotificationsEnabled?: boolean;
  squadReachNotificationsEnabled?: boolean;
  resultsNotificationsEnabled?: boolean;
  squadAdminNotificationsEnabled?: boolean;
  allowCrossSquadRatings?: boolean;
  visibility?: ProfileVisibility;
  onboardingVersion?: UpdateProfileInput["onboardingVersion"];
};

/**
 * Which columns the caller actually asked to change.
 *
 * `undefined` means *leave it*, `null` means *clear it*, and they arrive on the same object,
 * so the mapping has to be per-field rather than a spread. A spread of the parsed input would
 * write `undefined` into every omitted column — Drizzle skips `undefined` keys today, which
 * makes this the kind of correctness that holds by a library's convention rather than by the
 * code saying what it means.
 */
export function profilePatch(input: UpdateProfileInput): ProfilePatch {
  const patch: ProfilePatch = {};
  if (input.displayName !== undefined) {
    patch.displayName = acceptableName(input.displayName, "Account name");
  }
  if (input.nickname !== undefined) {
    patch.nickname = input.nickname === null ? null : acceptableName(input.nickname, "Nickname");
  }
  /**
   * Normalised with the same function the guest tap-in uses on `matchPlayers.guestSnap` —
   * trimmed, `@` stripped, lower-cased. Two spellings of one handle stored in two columns is
   * the drift this repo keeps paying for, and a handle differing only in case is the same
   * Snapchat account.
   *
   * **This does not make the field a claim key.** `claimShadowProfiles` matches the handle a
   * caller has *verified* against `matchPlayers.guestSnap`; it never reads this column, and
   * per the standing constraint on the board it must never be reachable from typed text.
   * Normalising here is about storing one representation, not about matching.
   *
   * **`normalizedSnapHandle` refuses what normalising empties**, which the first version did
   * not: `"@@"` satisfies the contract's raw `min(2)` and normalises to `""`, so a
   * syntactically valid request stored an empty handle. Shared with the guest tap-in rather
   * than re-checked here, so the two paths cannot disagree about what a usable handle is.
   */
  if (input.snapHandle !== undefined) {
    patch.snapHandle = input.snapHandle === null ? null : normalizedSnapHandle(input.snapHandle);
  }
  if (input.socialPlatform !== undefined) {
    // Null is the database's legacy/default representation of Snapchat.
    patch.socialPlatform = input.socialPlatform === "snapchat" ? null : input.socialPlatform;
  }
  if (input.positions !== undefined) patch.positions = [...input.positions];
  if (input.jerseyNo !== undefined) patch.jerseyNo = input.jerseyNo;
  if (input.matchNotificationsEnabled !== undefined) {
    patch.matchNotificationsEnabled = input.matchNotificationsEnabled;
  }
  if (input.matchCallsNotificationsEnabled !== undefined) patch.matchCallsNotificationsEnabled = input.matchCallsNotificationsEnabled;
  if (input.checkInNotificationsEnabled !== undefined) patch.checkInNotificationsEnabled = input.checkInNotificationsEnabled;
  if (input.squadReachNotificationsEnabled !== undefined) patch.squadReachNotificationsEnabled = input.squadReachNotificationsEnabled;
  if (input.resultsNotificationsEnabled !== undefined) patch.resultsNotificationsEnabled = input.resultsNotificationsEnabled;
  if (input.squadAdminNotificationsEnabled !== undefined) patch.squadAdminNotificationsEnabled = input.squadAdminNotificationsEnabled;
  if (input.allowCrossSquadRatings !== undefined) {
    patch.allowCrossSquadRatings = input.allowCrossSquadRatings;
  }
  if (input.visibility !== undefined) patch.visibility = input.visibility;
  if (input.onboardingVersion !== undefined) {
    patch.onboardingVersion = input.onboardingVersion;
  }
  if (input.appMode !== undefined) patch.appMode = input.appMode;
  return patch;
}

export type PlayerService = {
  get(playerId: string, viewerId: string, supportsSocialPlatform?: boolean): Promise<PlayerSummary>;
  /** Private account view; the preference is intentionally absent from public player cards. */
  getMine(playerId: string, supportsAppMode?: boolean, supportsSocialPlatform?: boolean): Promise<MyProfile>;
  /** Absent lists profiles visible to the viewer; a `squadId` lists that viewer's squad. */
  list(squadId?: string, viewerId?: string, query?: string,
    supportsSocialPlatform?: boolean): Promise<PlayerSummary[]>;
  /** CB-31. Editing your own profile; the caller is the session user, never a path parameter. */
  update(playerId: string, input: UpdateProfileInput, supportsAppMode?: boolean,
    supportsSocialPlatform?: boolean): Promise<MyProfile>;
};

export function createPlayerService(db: Db = getDb()): PlayerService {
    async function loadSummary(playerId: string, viewerId: string, supportsSocialPlatform = true) {
      assertVisiblePlayerId(playerId);
      const [view] = await db
        .select({
          userId: users.id,
          userName: users.name,
          userImage: users.image,
          profile: profiles,
        })
        .from(users)
        .leftJoin(profiles, eq(profiles.userId, users.id))
        .where(and(eq(users.id, playerId), profileVisibleTo(db, viewerId)));
      if (!view) throw new ApiError("not_found", "Player not found");

      const [histories, awards, recruiting] = await Promise.all([
        loadHistories(db, [playerId], new Date()),
        loadMvpAwardCounts(db, [playerId]),
        loadRecruiting(db, [playerId]),
      ]);
      const summary = toPlayerSummary(
        view,
        histories,
        supportsSocialPlatform,
        awards.get(playerId) ?? 0,
        recruiting.get(playerId),
      );
      if (!summary) throw new ApiError("not_found", "Player not found");
      return { summary, rewards: recruiting.get(playerId) };
    }
  const service: PlayerService = {
    async get(playerId, viewerId, supportsSocialPlatform = true) {
      return (await loadSummary(playerId, viewerId, supportsSocialPlatform)).summary;
    },

    async getMine(playerId, supportsAppMode = true, supportsSocialPlatform = true) {
      const [loaded, preference] = await Promise.all([
        loadSummary(playerId, playerId, supportsSocialPlatform),
        db.select({
          showDayRating: dayRatingVisible(),
          notificationsEnabled: profiles.matchNotificationsEnabled,
          matchCallsNotificationsEnabled: profiles.matchCallsNotificationsEnabled,
          checkInNotificationsEnabled: profiles.checkInNotificationsEnabled,
          squadReachNotificationsEnabled: profiles.squadReachNotificationsEnabled,
          resultsNotificationsEnabled: profiles.resultsNotificationsEnabled,
          squadAdminNotificationsEnabled: profiles.squadAdminNotificationsEnabled,
          allowCrossSquadRatings: profiles.allowCrossSquadRatings,
          onboardingVersion: profiles.onboardingVersion,
          visibility: profiles.visibility,
          lineupViewMode: profiles.lineupViewMode,
          lineupViewRevision: profiles.lineupViewRevision,
          appMode: profiles.appMode,
          appModeChosenAt: profiles.appModeChosenAt,
        })
          .from(profiles)
          .where(eq(profiles.userId, playerId)),
      ]);
      const { summary, rewards } = loaded;
      const row = preference[0];
      if (!row) throw new ApiError("not_found", "Player not found");
      // Only route check-ins carry measured-location fields. Vouches and host additions
      // are attendance evidence, but never evidence that the player claimed their OG badge.
      if (summary.isFoundingMember && summary.ogBadgeRevealedAt === null) {
        const now = new Date();
        const [revealed] = await db.update(profiles).set({ ogBadgeRevealedAt: now, updatedAt: now })
          .where(and(eq(profiles.userId, playerId), isNull(profiles.ogBadgeRevealedAt), sql`exists (
            select 1 from ${events} where ${events.userId} = ${playerId}
            and ${events.kind} in ('attendance.present', 'attendance.late')
            and ${events.createdAt} <= ${now.toISOString()}::timestamptz
            and jsonb_typeof(${events.payload}->'distanceM') = 'number'
            and ${events.payload} ? 'accuracyM'
          )`)).returning({ at: profiles.ogBadgeRevealedAt });
        if (revealed?.at) summary.ogBadgeRevealedAt = revealed.at.toISOString();
      }
      if (rewards && !rewards.code) rewards.code = (await createReferralService(db).summary(playerId)).code;
      // A self-healed OG reveal above must be reflected immediately in the badge projection.
      if (rewards && summary.isFoundingMember && summary.ogBadgeRevealedAt && !rewards.earnedBadges.includes('founder')) {
        rewards.earnedBadges.push('founder');
        rewards.displayedBadge ??= 'founder';
      }
      return {
        ...summary,
        ...(rewards ? { displayedBadge: rewards.displayedBadge, recruiting: {
          code: rewards.code, qualifiedCount: rewards.qualifiedCount, latenessLost: rewards.latenessLost,
          restored: rewards.restored, banked: rewards.banked, earnedBadges: rewards.earnedBadges,
          invitesToNextRating: rewards.invitesToNextRating, targetRating: rewards.targetRating,
          invitesToRecoverAll: rewards.invitesToRecoverAll,
          latestDeductionId: rewards.latestDeductionId, unseenLateness: rewards.unseenLateness,
        } } : {}),
        showDayRating: row.showDayRating,
        matchNotificationsEnabled: row.notificationsEnabled,
        matchCallsNotificationsEnabled: row.matchCallsNotificationsEnabled,
        checkInNotificationsEnabled: row.checkInNotificationsEnabled,
        squadReachNotificationsEnabled: row.squadReachNotificationsEnabled,
        resultsNotificationsEnabled: row.resultsNotificationsEnabled,
        squadAdminNotificationsEnabled: row.squadAdminNotificationsEnabled,
        lineupViewMode: row.lineupViewMode,
        lineupViewRevision: row.lineupViewRevision,
        supportsSquadMatchSettings: true,
        allowCrossSquadRatings: row.allowCrossSquadRatings,
        onboardingVersion: row.onboardingVersion,
        visibility: row.visibility,
        // A pre-CV-181 client is always served the playing world, even if another device
        // has switched this account. That is the installed-client compatibility contract.
        appMode: supportsAppMode ? row.appMode : "playing",
        appModeChosen: row.appModeChosenAt !== null,
        canOrganize: supportsAppMode,
      };
    },

    /**
     * Ordinary profile fields remain one atomic `UPDATE`. Consent changes instead lock the
     * profile row in a transaction so a concurrent rating submission cannot observe a stale
     * choice after it has acquired the same participant locks. The read that follows can in
     * principle see a later write — which is correct, because the caller wants the profile as
     * it now stands rather than a snapshot of only its own write.
     *
     * **A missing row is refused rather than inserted.** CB-9 made profile creation atomic
     * with user creation precisely so that a user without a profile cannot exist; upserting
     * here would paper over that invariant breaking and leave the failure to be discovered
     * somewhere with less context.
     */
    async update(playerId, rawInput, supportsAppMode = true, supportsSocialPlatform = true) {
      // A bundle that cannot name a platform edits a Snapchat handle: its new handle resets the
      // platform to the legacy meaning, and it cannot set one.
      const { socialPlatform: requestedPlatform, ...rest } = rawInput;
      const input: UpdateProfileInput = supportsSocialPlatform
        ? rawInput
        : { ...rest, ...(rawInput.snapHandle !== undefined ? { socialPlatform: "snapchat" as const } : {}) };
      void requestedPlatform;
      assertVisiblePlayerId(playerId);
      if (input.recruitingSeen !== undefined) {
        if (Object.entries(input).some(([key, value]) => key !== 'recruitingSeen' && value !== undefined)) {
          throw new ApiError('validation_failed', 'Mark recruiting seen separately from profile changes.');
        }
        await db.transaction(async tx => {
          await tx.select({ id: profiles.userId }).from(profiles).where(eq(profiles.userId, playerId)).for('update');
          const [audit] = await tx.select({ id: events.id }).from(events).where(and(
            eq(events.id, input.recruitingSeen!),
            inArray(events.kind, ['rating.lateness.applied', 'rating.lateness.corrected']),
            sql`${events.payload}->'players' ? ${playerId}`,
            sql`coalesce((${events.payload}->'players'->${playerId}->>'penalty')::double precision, 0) > 0`,
          ));
          if (!audit) throw new ApiError('validation_failed', 'That lateness deduction is not yours.');
          const [seen] = await tx.select({ id: events.id }).from(events).where(and(
            eq(events.userId, playerId), eq(events.kind, 'profile.recruiting.seen'),
            sql`${events.payload}->>'deductionId' = ${audit.id}`,
          )).limit(1);
          if (!seen) await tx.insert(events).values({ userId: playerId, kind: 'profile.recruiting.seen',
            payload: { deductionId: audit.id }, createdAt: sql`clock_timestamp()` });
        });
        return service.getMine(playerId, supportsAppMode, supportsSocialPlatform);
      }
      if (input.displayedBadge !== undefined) {
        if (Object.entries(input).some(([key, value]) => key !== 'displayedBadge' && value !== undefined)) {
          throw new ApiError('validation_failed', 'Save your badge separately from other profile changes.');
        }
        await db.transaction(async tx => {
          await tx.select({ id: profiles.userId }).from(profiles).where(eq(profiles.userId, playerId)).for('update');
          const rewards = (await loadRecruiting(tx, [playerId])).get(playerId);
          if (!rewards?.earnedBadges.includes(input.displayedBadge!)) {
            throw new ApiError('validation_failed', 'Choose a badge you have earned.');
          }
          await tx.insert(events).values({ userId: playerId, kind: 'profile.badge.selected',
            createdAt: sql`clock_timestamp()`, payload: { badge: input.displayedBadge } });
        });
        return service.getMine(playerId, supportsAppMode, supportsSocialPlatform);
      }
      if (input.appMode !== undefined && !supportsAppMode) {
        throw new ApiError("forbidden", "This app version cannot change account mode");
      }
      const patch = profilePatch(input);
      const persistedPatch = input.appMode === undefined
        ? patch
        : {
            ...patch,
            appModeChosenAt: sql<Date>`coalesce(${profiles.appModeChosenAt}, now())`,
          };

      /**
       * An empty body is valid — every field is optional — and means "change nothing". Writing
       * anyway would bump `updatedAt` on a request that asked for nothing.
       *
       * **But the invariant still has to hold, and that was the blocker.** The row-count check
       * below is the only thing enforcing "a profile must exist", so skipping the write skipped
       * the check — and `get` then left-joins the missing row and synthesises a perfectly
       * successful summary out of the `users` row. The refusal this function documents held
       * for every input except the one that did nothing. Asked explicitly instead, so the
       * no-op stays a no-op and the claim stays true.
       */
      if (input.showDayRating !== undefined) {
        await db.transaction(async tx => {
          const [locked] = await tx.select({ userId: profiles.userId }).from(profiles)
            .where(eq(profiles.userId, playerId)).for('update');
          if (!locked) throw new ApiError('not_found', 'Player not found');
          if (!await hasDayRatingColumn(tx, playerId)) throw new ApiError('validation_failed', 'Match rating privacy is not available yet. Please try again after the server update.');
          if (Object.keys(patch).length > 0) await tx.update(profiles).set({ ...persistedPatch, updatedAt: new Date() }).where(eq(profiles.userId, playerId));
          await tx.update(dayRatingProfiles).set({ showDayRating: input.showDayRating }).where(eq(dayRatingProfiles.userId, playerId));
        });
      } else if (Object.keys(patch).length === 0) {
        const [existing] = await db
          .select({ userId: profiles.userId })
          .from(profiles)
          .where(eq(profiles.userId, playerId));
        if (!existing) throw new ApiError("not_found", "Player not found");
      } else if (input.allowCrossSquadRatings !== undefined) {
        const updatedCount = await db.transaction(async (tx) => {
          // Rating submission locks this same profile row before its separate consent read. The
          // conflicting row locks serialize consent withdrawal with both initial and corrected taps.
          const [locked] = await tx.select({ userId: profiles.userId })
            .from(profiles)
            .where(eq(profiles.userId, playerId))
            .for("update");
          if (!locked) return 0;
          const updated = await tx
            .update(profiles)
            .set({ ...persistedPatch, updatedAt: new Date() })
            .where(eq(profiles.userId, playerId))
            .returning({ userId: profiles.userId });
          return updated.length;
        });
        if (updatedCount !== 1) throw new ApiError("not_found", "Player not found");
      } else {
        const updated = await db
          .update(profiles)
          .set({ ...persistedPatch, updatedAt: new Date() })
          .where(eq(profiles.userId, playerId))
          .returning({ userId: profiles.userId });
        if (updated.length !== 1) throw new ApiError("not_found", "Player not found");
      }

      return service.getMine(playerId, supportsAppMode, supportsSocialPlatform);
    },

    async list(squadId?: string, viewerId?: string, query?: string, supportsSocialPlatform = true) {
      /**
       * **Unfiltered means every registered profile, and that is no longer "the squad" — CV-79.**
       *
       * The 2026-08-14 decision that squad *means* every profile was true while one squad held
       * everybody. **Creating a second squad did not make it a bug; it made the definition
       * expire.** So the unfiltered form survives for the caller that genuinely wants everybody —
       * the invite picker — and the Squad tab passes a `squadId`.
       *
       * CV-106 narrows "everybody" at the discovery boundary: the unscoped form now means
       * every profile visible to this viewer, not every profile stored in the system.
       * The demo account stays excluded either way: it is not a person in either reading.
       */
      if (squadId) {
        // Search deliberately exposes only discovery data. Requiring membership here prevents
        // an authenticated stranger from turning a search-result id into the squad's roster.
        // Keep this in the service, not only the route, so another caller cannot bypass it.
        const [membership] = viewerId ? await db
          .select({ id: squadMembers.id })
          .from(squadMembers)
          .where(and(eq(squadMembers.squadId, squadId), eq(squadMembers.userId, viewerId))) : [];
        if (!membership) {
          throw new ApiError("not_a_squad_member", "You are not in this squad");
        }
      }

      const views = await db
        .select({
          userId: users.id,
          userName: users.name,
          userImage: users.image,
          profile: profiles,
        })
        .from(users)
        .innerJoin(profiles, eq(profiles.userId, users.id))
        .where(and(
          ne(users.id, DEMO_HOST_ID),
          isNull(profiles.suspendedAt),
          // Account deletion anonymises the user/profile rows for history but removes every
          // OAuth account. A tombstone is therefore not a registered profile for either the
          // invite picker or a live squad roster.
          inArray(users.id, db.select({ userId: accounts.userId }).from(accounts)),
          squadId
            ? inArray(users.id, db.select({ userId: squadMembers.userId })
                .from(squadMembers).where(eq(squadMembers.squadId, squadId)))
            : profileVisibleTo(db, viewerId ?? null),
          query
            ? or(
                ilike(profiles.displayName, `%${query}%`),
                ilike(profiles.nickname, `%${query}%`),
                ilike(users.name, `%${query}%`),
                ilike(profiles.snapHandle, `%${query}%`),
              )
            : undefined,
          /**
           * **CV-165. Only one direction of a block hides anybody, and it is not the blocker's.**
           *
           * CV-156 filtered both directions, which read as symmetric and safe and was neither.
           * `listUserBlocks` is reachable from one screen — the player profile — so excluding the
           * people *you* blocked removed the only route to unblocking them: once a shared match
           * aged out of recents the block became permanent. It also made
           * `listSquadMembers` disagree with CV-157's authoritative count, which is the owner's
           * *"the squad number is a lie"*. **Both defects are this clause.**
           *
           * **Kept: rows where the other person blocked the viewer.** That half discloses nothing
           * — they simply never appear — and removing it would hand somebody back visibility of a
           * person who cut them off. **Dropped: rows where the viewer is the blocker.** You can
           * see whom you blocked, because you already know, and you need the profile to undo it.
           *
           * The asymmetry is the point: a badge on this row is a tool for managing your own block.
           * The blocked person is never shown one and never learns they were blocked.
           */
          viewerId
            ? sql`not exists (
                select 1 from ${userBlocks}
                where ${userBlocks.blockerId} = ${users.id} and ${userBlocks.blockedUserId} = ${viewerId}
              )`
            : undefined,
        ))
        .orderBy(asc(profiles.displayName))
        .limit(query ? 20 : 10_000);
      const userIds = views.map((view) => view.userId);
      const [histories, awards, recruiting] = await Promise.all([
        loadHistories(db, userIds, new Date()),
        loadMvpAwardCounts(db, userIds),
        loadRecruiting(db, userIds),
      ]);
      return toPlayerSummaries(views, histories, supportsSocialPlatform, awards, recruiting);
    },
  };

  return service;
}
