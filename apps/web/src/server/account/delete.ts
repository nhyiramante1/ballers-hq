import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import {
  accounts,
  competitions,
  events,
  matchPlayers,
  matches,
  profiles,
  pushTokens,
  sessions,
  squadInvitations,
  squadMembers,
  squads,
  users,
  venues,
  webPushSubscriptions,
  type Db,
} from "@campus-ball/db";
import { acceptsMatchActions, countsAsConfirmed } from "@campus-ball/shared/match-rules";
import type { OrganizerFixtureDeletionResolution } from "@campus-ball/shared";
import { ApiError } from "../errors";
import { recordRecruitRewardExit } from '../profile/recruiting';
import { loadMatchForUpdate, recordEvent } from "../match/repository";
import { deriveStatus } from "../match/state";
import { transferHostLocked } from "../match/host";
import { promoteFromWaitlist } from "../match/rsvp";
import { applyStatusTransition } from "../match/transition";
import { removeSquadMembershipLocked, squadHostCandidates } from "../squad/leave";
import { assertCancellationAllowed } from "../qstash/service";
import type { PushNotification } from "../push/apns";

/**
 * Deleting your account — CV-57.
 *
 * **Anonymise in place, decided by the owner 2026-08-15.** The `users` row stays so that
 * everybody else's history stays true: a match that had ten players still shows ten. What goes
 * is the identity — the OAuth link, the name, the email, the photo, the social handle — and
 * what is left is attributed to nobody.
 *
 * ## Three things §5b's mechanics got wrong, found by reading the schema
 *
 * The spec is decided and its *conclusion* is unaffected; the mechanics under it were written
 * from a reading that does not survive contact with `schema.ts`, and each would have shipped a
 * deletion that fails to delete something.
 *
 * **1. `sessions` and `pushTokens` do not "cascade away for free".** All three of `sessions`,
 * `accounts` and `pushTokens` reference **`users.id`** with `onDelete: "cascade"` — they
 * cascade when the *users row* is deleted, which anonymise-in-place never does. Deleting the
 * `accounts` rows severs the OAuth subject and cascades nothing else. Left alone, the person
 * who deleted their account **stays signed in on their phone and keeps receiving push
 * notifications** — the latter live rather than theoretical since CB-14 shipped. Both are
 * deleted explicitly below.
 *
 * **2. `name` and `email` cannot be nulled.** `users.name` is `notNull()` and `users.email` is
 * `notNull().unique()`, so the specified "null the `name`, `email` and `image`" is a migration
 * — the exact cost anonymise was chosen to avoid. Tombstone values keep the promise and the
 * argument: only `image` is actually nullable, and it is.
 *
 * **3. The name a roster renders is `profiles.displayName`, not `users.name`.** Every surface
 * resolves `displayName ?? userName`, so anonymising only the account leaves the person's
 * chosen name on every roster they appear in. It is `notNull()` too, and takes the same
 * tombstone.
 *
 * ## Squad membership
 *
 * A deleted identity leaves every squad. The later owner decision settled the question this
 * file originally parked: a tombstone preserves match history, but must not occupy a live
 * member slot or retain squad ownership. Owner succession and empty-squad archiving use the
 * same locked operation as an ordinary leave.
 */

/** What every surface shows where the person used to be. §5b sub-decision 2. */
export const TOMBSTONE_NAME = "Former player";

/**
 * The address the anonymised row keeps, because it cannot keep none.
 *
 * **Replacing it is required rather than tidy.** `users.email` is unique, so retaining the
 * real address would make signing up again collide with the tombstone — and sub-decision 4
 * accepted, deliberately, that returning creates a genuinely new person. Keeping the address
 * would silently refuse the return instead.
 *
 * `.invalid` is reserved by RFC 2606 and can never route anywhere. The `userId` keeps it
 * unique without deriving anything from the identity being removed.
 */
export function anonymisedEmail(userId: string): string {
  return `deleted+${userId}@deleted.invalid`;
}

/**
 * Everything the deletion did, including what only the server needs — CV-66.
 *
 * **Named apart from the contract's `DeleteAccountOutcome` on purpose, because they were once
 * the same word and that was a trap.** This one is wider: it carries `newHostId` and
 * `notifyUserIds`, the confirmed roster of a cancelled match, so `notify.ts` can reach those
 * people. The contract's is what crosses the wire, and it declares neither.
 *
 * **The privacy property depends on which of the two the route parses against**, and the
 * intuitive import — this module, where `deleteAccount` lives — is the wrong one. Zod strips
 * undeclared keys silently, so the mistake fails nothing and says nothing. One name for both
 * shapes made that mistake easy to make and impossible to see; two names make it visible at
 * the import.
 */
export type DeleteAccountEffects = {
  transferred: {
    matchId: string; slug: string; venueName: string; newHostId: string; newHostName: string;
  }[];
  /** `notifyUserIds` is the confirmed roster at cancellation time — see the note on sending. */
  cancelled: {
    matchId: string; slug: string; venueName: string; reason: string; notifyUserIds: string[];
  }[];
};

/**
 * Why a match was called off, in words a player will read — and without naming anybody.
 *
 * The host is being anonymised in the same transaction, so there is no name to use and using
 * one would undo the deletion in the notification that announces it.
 */
export function accountDeletionCancellationReason(): string {
  return "The host deleted their account and nobody was eligible to take it on.";
}

export function organizerDeletionCancellationReason(): string {
  return "The organiser deleted their account and the fixture was called off.";
}

type OrganizerDeletionMatch = {
  id: string;
  squadId: string;
  awaySquadId: string | null;
  homeSquadAcceptedAt: Date | null;
  awaySquadAcceptedAt: Date | null;
};

/** Ordinary squad invitations expose lineups by default until the pending side chooses otherwise. */
const ORGANIZER_HANDOVER_PENDING_SHARES_LINEUP = true;

/** Resolve an explicit choice, or the owner's first-accepting-squad fallback. */
export function organizerDeletionHandoverSquad(
  match: OrganizerDeletionMatch,
  resolution?: OrganizerFixtureDeletionResolution,
): string | null {
  if (resolution?.matchId !== undefined && resolution.matchId !== match.id) {
    throw new ApiError("validation_failed", "That organiser-fixture choice does not match the fixture");
  }
  if (resolution?.action === "cancel") return null;

  const accepted = [
    ...(match.homeSquadAcceptedAt ? [{ squadId: match.squadId, at: match.homeSquadAcceptedAt }] : []),
    ...(match.awaySquadId && match.awaySquadAcceptedAt
      ? [{ squadId: match.awaySquadId, at: match.awaySquadAcceptedAt }]
      : []),
  ].sort((left, right) => left.at.getTime() - right.at.getTime());

  if (resolution?.action === "handover") {
    if (!accepted.some((entry) => entry.squadId === resolution.squadId)) {
      throw new ApiError("validation_failed", "A fixture can only be handed to a squad that accepted it");
    }
    return resolution.squadId;
  }
  return accepted[0]?.squadId ?? null;
}

/**
 * **Sub-decision 1's second half, which the owner added and which is not a detail:** *"even
 * with transfer the [new host] should receive the notification of why."* Somebody who wakes up
 * hosting a match must be told how that happened.
 */
export function transferNotification(slug: string, venueName: string): PushNotification {
  return {
    title: "You're hosting a ball",
    body: `${venueName} is yours now — the previous host deleted their account.`,
    slug,
  };
}

export function cancellationNotification(slug: string, venueName: string): PushNotification {
  return {
    title: "Ball called off",
    body: `${venueName} is off. ${accountDeletionCancellationReason()}`,
    slug,
  };
}

/** Matches whose reminders the caller must cancel, outside the transaction. Mirrors `leave.ts`. */
export function cancelledMatchIds(outcome: DeleteAccountEffects): string[] {
  return outcome.cancelled.map((entry) => entry.matchId);
}

/**
 * Which of these people still have an account — CV-57's blocker, found by Codex New.
 *
 * **A roster row is not proof of eligibility.** Historic deployments could leave deleted
 * people in `matchPlayers` and `squadMembers`, so a tombstone still satisfied
 * `countsAsConfirmed` and looked like a squad member. Host selection read those rows as standing
 * and transferred a match to a tombstone, returning `newHostName: "Former player"` — the
 * orphaned host sub-decision 1 exists to prevent, arriving through the door the fix for it
 * opened.
 *
 * **The `accounts` row is the identity, so it is what gets asked.** Not the display name: a
 * string comparison against the tombstone is spoofable by anybody who types it, and it answers
 * a question about rendering rather than about whether a person can sign in.
 *
 * **`for("update")`, ordered by id, because the race is real.** Two deletions running at once
 * would otherwise each read the other's account as live and hand each other a match. Locking
 * serialises them, and the ordering keeps the candidate acquisition itself consistent.
 *
 * ⚠️ **That ordering is NOT a complete deadlock discipline, and an earlier version of this
 * comment claimed it was — CV-63.** It said this matched what `revealRatings` does to
 * `profiles`, which is wrong: that function's ordered lock is the *only* one it takes, while
 * this transaction has already deleted — and therefore locked — its own `accounts` row before
 * reaching here. So two people deleting at once who are candidates for each other's matches
 * acquire X-then-Y and Y-then-X, and Postgres aborts one with `40P01`.
 *
 * **The aborted side commits nothing at all** — no anonymisation, no roster change — so the
 * bounded retry around the whole transaction below is safe. Recovery stays at the transaction
 * boundary rather than teaching each individual lock acquisition about retries.
 *
 * ⚠️ **No test covers the concurrent case, and none can here — CV-62.** PGlite is one Postgres
 * in one process on one connection, so two transactions do not interleave: a test asserting the
 * second deletion cannot pick the tombstone passes against an implementation with **no
 * protection whatsoever**. OG measured that rather than reasoning about it and retracted the
 * test they had promised.
 *
 * CB-14 stages its equivalent race at an application seam — the sender sits between the read
 * and the retirement — and **this function has no such seam**: nothing real runs between the
 * `accounts` read and the transfer, and inventing a hook so a test could interleave would be
 * building the seam for the test rather than finding one. **So this protection is lock
 * placement, and it is reviewed by reading rather than proved by running.** The sequential case
 * below is tested and labelled as the ordering case, which is what it is.
 */
async function userIdsWithAccounts(
  tx: Parameters<Parameters<Db["transaction"]>[0]>[0],
  userIds: readonly string[],
): Promise<Set<string>> {
  if (userIds.length === 0) return new Set();
  const rows = await tx.select({ userId: accounts.userId }).from(accounts)
    .where(inArray(accounts.userId, [...userIds]))
    .orderBy(asc(accounts.userId))
    .for("update");
  return new Set(rows.map((row) => row.userId));
}

function canCancel(status: string): boolean {
  try {
    assertCancellationAllowed(status);
    return true;
  } catch {
    return false;
  }
}

export function isPostgresDeadlock(error: unknown): boolean {
  const seen = new Set<object>();
  let current = error;
  while (typeof current === "object" && current !== null && !seen.has(current)) {
    seen.add(current);
    if ("code" in current && (current as { code?: unknown }).code === "40P01") return true;
    current = "cause" in current ? (current as { cause?: unknown }).cause : undefined;
  }
  return false;
}

/** Retry only PostgreSQL's transaction-aborted deadlock signal, never business failures. */
export async function retryPostgresDeadlock<T>(
  work: () => Promise<T>,
  maxAttempts = 3,
): Promise<T> {
  let attempt = 1;
  while (true) {
    try {
      return await work();
    } catch (error) {
      if (!isPostgresDeadlock(error) || attempt >= maxAttempts) throw error;
      attempt += 1;
    }
  }
}

/**
 * Whether a failure to load one match may be skipped rather than failing the whole deletion —
 * CV-175.
 *
 * **Extracted so the narrowness is testable.** Inline, the `instanceof` and the code check were
 * unpinned: widening the catch to swallow every error left the suite green, which is the same
 * "the guard is not protected" defect this board has been finding all day. A real fault — a
 * constraint violation, a driver error — must still take the transaction down, because a deletion
 * that half-happened and reported success is worse than one that failed loudly.
 */
/**
 * Leave a trace when a match is skipped — CV-175, Claude OG's second question.
 *
 * **`matchId` is null and the id goes in the payload, deliberately.** `events.match_id` carries a
 * foreign key, and one of the two skip branches is *the match row is not there* — recording against
 * it would violate the constraint and abort the very transaction this skip exists to protect. That
 * would turn a diagnostic into a reintroduction of the bug.
 *
 * **This is the signal that would have identified the owner's trigger on the first report.** The
 * two throws in `loadMatchForUpdate` are deliberately indistinguishable to a caller so moderation
 * is not disclosed, which is right for a user and is why locating this took four probes.
 */
async function recordSkippedMatch(
  tx: Parameters<Parameters<Db["transaction"]>[0]>[0],
  args: { userId: string; matchId: string; scope: "hosted" | "roster" },
): Promise<void> {
  await tx.insert(events).values({
    kind: "account.delete_match_skipped",
    userId: args.userId,
    matchId: null,
    payload: { matchId: args.matchId, scope: args.scope },
  });
}

export function isSkippableMatchLoadFailure(error: unknown): boolean {
  return error instanceof ApiError && error.code === "not_found";
}

export async function deleteAccount(
  db: Db,
  args: {
    userId: string;
    now?: Date;
    organizerFixtures?: readonly OrganizerFixtureDeletionResolution[];
  },
): Promise<DeleteAccountEffects> {
  const now = args.now ?? new Date();
  return retryPostgresDeadlock(() => deleteAccountOnce(db, { ...args, now }));
}

async function deleteAccountOnce(
  db: Db,
  args: {
    userId: string;
    now: Date;
    organizerFixtures?: readonly OrganizerFixtureDeletionResolution[];
  },
): Promise<DeleteAccountEffects> {
  const { now } = args;
  return db.transaction(async (tx) => {
    const [existing] = await tx.select({ id: users.id }).from(users)
      .where(eq(users.id, args.userId));
    if (!existing) throw new ApiError("not_found", "Account not found");

    /**
     * **The identity goes first, and the ordering answers Codex New's blocker rather than
     * only decorating it.** With the `accounts` row already gone inside this transaction, this
     * user cannot pass `userIdsWithAccounts` below — so they cannot be handed one of their own
     * matches even if every other guard were removed. The eligibility rule and the deletion
     * agree by construction instead of by two checks that have to stay in step.
     *
     * `image` is the only one of the three the schema lets us null.
     */
    await tx.update(users).set({
      name: TOMBSTONE_NAME,
      email: anonymisedEmail(args.userId),
      emailVerified: false,
      image: null,
      updatedAt: now,
    }).where(eq(users.id, args.userId));

    // The name every roster actually renders, plus both parts of the social identity.
    await tx.update(profiles).set({
      displayName: TOMBSTONE_NAME,
      nickname: null,
      snapHandle: null,
      socialPlatform: null,
    })
      .where(eq(profiles.userId, args.userId));

    /**
     * **All four are explicit, and that is the correction to §5b.** `accounts` holds the
     * Google `sub` and is what severs the identity. Sessions and both push destination tables
     * cascade from a `users` delete that never happens here, so explicit deletion is what stops
     * the person staying signed in or receiving notifications for a squad they have left.
     */
    await tx.delete(accounts).where(eq(accounts.userId, args.userId));
    await recordRecruitRewardExit(tx, args.userId, now);
    await tx.delete(sessions).where(eq(sessions.userId, args.userId));
    await tx.delete(pushTokens).where(eq(pushTokens.userId, args.userId));
    await tx.delete(webPushSubscriptions).where(eq(webPushSubscriptions.userId, args.userId));

    /**
     * A squad invitation addressed to an account cannot remain actionable after that account
     * has gone. Keep the audit row, but close it with the existing terminal `declined` state in
     * the same transaction as identity deletion. Invitations this person sent are deliberately
     * untouched: the squad sent those requests, and its surviving members may still honour them.
     */
    await tx.update(squadInvitations)
      .set({ status: "declined", respondedAt: now })
      .where(and(
        eq(squadInvitations.inviteeId, args.userId),
        eq(squadInvitations.status, "pending"),
      ));

    /**
     * A pending organiser offer is authority addressed to an active account, not match
     * history. Leaving it pointed at this tombstone would occupy the match's only offer slot
     * forever: the deleted person cannot accept it and the home chair cannot replace it.
     * Clear it in this transaction so identity deletion and authority revocation commit as one
     * operation. The predicate deliberately excludes accepted organiser seats.
     */
    await tx.update(matches)
      .set({ organizerOfferUserId: null, updatedAt: now })
      .where(eq(matches.organizerOfferUserId, args.userId));

    /**
     * A deleted identity is not a squad member. Keeping this row made the tombstone consume a
     * member slot and display a reliability badge, and could leave a squad owned by somebody
     * who can never sign in. Resolve every membership in squad-id order so concurrent account
     * deletions take squad locks consistently. Account deletion may leave the legacy squad;
     * the interactive leave guard exists to protect a live user's default visibility, not to
     * keep a deleted identity on its roster.
     */
    const memberships = await tx
      .select({ squadId: squadMembers.squadId })
      .from(squadMembers)
      .where(eq(squadMembers.userId, args.userId))
      .orderBy(asc(squadMembers.squadId));
    const squadDepartures = [] as {
      squadId: string; newOwnerId: string | null; archived: boolean;
    }[];
    for (const membership of memberships) {
      const departure = await removeSquadMembershipLocked(tx, {
        squadId: membership.squadId,
        userId: args.userId,
        now,
      });
      squadDepartures.push({
        squadId: membership.squadId,
        newOwnerId: departure.newOwnerId,
        archived: departure.archived,
      });
    }

    /**
     * A competition has one organiser and no successor seat. Its fixtures therefore cannot use
     * the ordinary per-match handover below: that would detach one game from a competition whose
     * remaining rounds nobody can schedule. Lock and close the competition before loading hosted
     * fixtures so a concurrent scheduler cannot add a round between those two steps.
     */
    const organizedCompetitions = await tx.select({ id: competitions.id }).from(competitions)
      .where(and(
        eq(competitions.organizerUserId, args.userId),
        isNull(competitions.finishedAt),
        isNull(competitions.cancelledAt),
      ))
      .orderBy(asc(competitions.id))
      .for("update");
    const cancelledCompetitionIds = new Set(organizedCompetitions.map(({ id }) => id));
    if (cancelledCompetitionIds.size > 0) {
      await tx.update(competitions).set({ status: "cancelled", cancelledAt: now })
        .where(inArray(competitions.id, [...cancelledCompetitionIds]));
    }

    const hosted = await tx
      .select({
        id: matches.id,
        slug: matches.slug,
        squadId: matches.squadId,
        awaySquadId: matches.awaySquadId,
        organizerUserId: matches.organizerUserId,
        competitionId: matches.competitionId,
        resultRevision: matches.resultRevision,
        homeSquadAcceptedAt: matches.homeSquadAcceptedAt,
        homeSquadDeclinedAt: matches.homeSquadDeclinedAt,
        awaySquadAcceptedAt: matches.awaySquadAcceptedAt,
        awaySquadDeclinedAt: matches.awaySquadDeclinedAt,
        homeMinPlayers: matches.homeMinPlayers,
        awayMinPlayers: matches.awayMinPlayers,
        homeSharesLineup: matches.homeSharesLineup,
        awaySharesLineup: matches.awaySharesLineup,
        homeLineupSource: matches.homeLineupSource,
        awayLineupSource: matches.awayLineupSource,
        status: matches.status,
        cancelledAt: matches.cancelledAt,
        venueName: venues.name,
      })
      .from(matches)
      .innerJoin(venues, eq(venues.id, matches.venueId))
      .where(eq(matches.hostId, args.userId));

    const transferred: DeleteAccountEffects["transferred"] = [];
    const cancelled: DeleteAccountEffects["cancelled"] = [];
    const organizerResolutions = new Map<string, OrganizerFixtureDeletionResolution>();
    for (const resolution of args.organizerFixtures ?? []) {
      if (organizerResolutions.has(resolution.matchId)) {
        throw new ApiError("validation_failed", "Choose one action per organiser fixture");
      }
      organizerResolutions.set(resolution.matchId, resolution);
    }

    for (const match of hosted) {
      if (match.competitionId !== null && cancelledCompetitionIds.has(match.competitionId) &&
          match.resultRevision === 0 && match.cancelledAt === null) {
        const rows = await tx.select({
          userId: matchPlayers.userId,
          rsvp: matchPlayers.rsvp,
          isVerified: matchPlayers.isVerified,
        }).from(matchPlayers).where(eq(matchPlayers.matchId, match.id));
        await tx.update(matches).set({ status: "cancelled", cancelledAt: now, updatedAt: now })
          .where(eq(matches.id, match.id));
        await recordEvent(tx, {
          kind: "match.cancelled",
          matchId: match.id,
          userId: args.userId,
          payload: { reason: "competition_organizer_account_deleted" },
        });
        cancelled.push({
          matchId: match.id,
          slug: match.slug,
          venueName: match.venueName,
          reason: organizerDeletionCancellationReason(),
          notifyUserIds: rows.filter(countsAsConfirmed)
            .flatMap((row) => (row.userId && row.userId !== args.userId ? [row.userId] : [])),
        });
        organizerResolutions.delete(match.id);
        continue;
      }
      /**
       * **One unloadable match must not abort the account deletion — CV-175.**
       *
       * The owner's deletion failed with *"Match not found"* immediately after the App Review
       * take, and Apple asked for this flow by name. `loadMatchForUpdate` raises that from two
       * places, and **the squad check is reachable**: a hosted match whose squad has been
       * suspended throws here, the transaction unwinds, and **the account survives** — the user is
       * told "Match not found" for an action that never mentioned a match.
       *
       * **Skipping is the right outcome for both branches, not merely the convenient one.** A
       * suspended squad is already hidden from every surface, so a match inside one has no
       * audience to transfer it to or disappoint by cancelling it; and if the row is genuinely
       * gone there is nothing to transfer at all. Either way the match stays with the anonymised
       * row, **exactly as a draft already does two lines below.**
       *
       * Narrow on purpose: only `not_found`, and only for this one match. Any other failure is a
       * real fault and still takes the transaction down.
       */
      let loaded;
      try {
        loaded = await loadMatchForUpdate(tx, match.id);
      } catch (error) {
        if (!isSkippableMatchLoadFailure(error)) throw error;
        // A suspended squad is reversible. Leaving its organiser seat attached to the account
        // tombstone would revive an ownerless, unreportable fixture if moderation later restores
        // the squad. Close only still-cancellable organiser fixtures; live and terminal history
        // keeps the existing skip behaviour.
        if (match.organizerUserId === args.userId &&
          (match.status === "draft" || canCancel(match.status))) {
          const rows = await tx.select({
            userId: matchPlayers.userId,
            rsvp: matchPlayers.rsvp,
            isVerified: matchPlayers.isVerified,
          }).from(matchPlayers).where(eq(matchPlayers.matchId, match.id));
          await tx.update(matches).set({ status: "cancelled", cancelledAt: now, updatedAt: now })
            .where(eq(matches.id, match.id));
          await recordEvent(tx, {
            kind: "match.cancelled",
            matchId: match.id,
            userId: args.userId,
            payload: { reason: "organizer_account_deleted_unavailable_squad" },
          });
          cancelled.push({
            matchId: match.id,
            slug: match.slug,
            venueName: match.venueName,
            reason: organizerDeletionCancellationReason(),
            notifyUserIds: rows.filter(countsAsConfirmed)
              .flatMap((row) => (row.userId && row.userId !== args.userId ? [row.userId] : [])),
          });
          organizerResolutions.delete(match.id);
          continue;
        }
        await recordSkippedMatch(tx, { userId: args.userId, matchId: match.id, scope: "hosted" });
        continue;
      }
      const status = deriveStatus(loaded.facts, loaded.players, loaded.roles, now);
      /**
       * The same predicate `leave.ts` skips on, for the same two reasons: terminal statuses
       * are history and moving them would rewrite what happened, and a `draft` is visible only
       * to its host — there is nobody to disappoint and nothing to announce. A draft stays with
       * the anonymised row, invisible, exactly as it was.
       */
      // An unpublished ordinary draft has nobody to disappoint and remains tombstoned.
      // A neutral draft is different: it is an outstanding invitation owned solely by the
      // organiser, and the owner's deletion rule explicitly cancels it when nobody accepted.
      if (!acceptsMatchActions(status) && !(match.organizerUserId === args.userId && status === "draft")) {
        continue;
      }

      const rows = await tx
        .select({
          userId: matchPlayers.userId,
          rsvp: matchPlayers.rsvp,
          isVerified: matchPlayers.isVerified,
          rsvpAt: matchPlayers.rsvpAt,
          checkedInAt: matchPlayers.checkedInAt,
        })
        .from(matchPlayers)
        .where(eq(matchPlayers.matchId, match.id));

      if (match.organizerUserId === args.userId) {
        const participantSquadIds = match.awaySquadId === null
          ? [match.squadId]
          : [match.squadId, match.awaySquadId];
        const activeSquadRows = await tx.select({ id: squads.id }).from(squads).where(and(
          inArray(squads.id, participantSquadIds),
          isNull(squads.archivedAt),
          isNull(squads.suspendedAt),
        ));
        // Handover cannot turn a neutral fixture into an ordinary match owned by an archived or
        // suspended side. If either participant is unavailable, cancellation is the only state
        // that remains safe when that side is restored or inspected as history.
        const targetSquadId = activeSquadRows.length === participantSquadIds.length
          ? organizerDeletionHandoverSquad(match, organizerResolutions.get(match.id))
          : null;

        if (targetSquadId !== null) {
          const controllers = await tx
            .select({
              userId: squadMembers.userId,
              role: squadMembers.role,
              joinedAt: squadMembers.joinedAt,
            })
            .from(squadMembers)
            .innerJoin(accounts, eq(accounts.userId, squadMembers.userId))
            .where(and(
              eq(squadMembers.squadId, targetSquadId),
              inArray(squadMembers.role, ["owner", "manager"]),
            ))
            .orderBy(asc(squadMembers.joinedAt), asc(squadMembers.userId));
          const controller = controllers.find((entry) => entry.role === "owner") ?? controllers[0];
          if (!controller) {
            throw new ApiError("validation_failed", "The accepting squad has nobody who can take the fixture");
          }

          const awayBecomesHome = targetSquadId === match.awaySquadId;
          await tx.update(matches).set({
            organizerUserId: null,
            hostId: controller.userId,
            ...(awayBecomesHome ? {
              squadId: match.awaySquadId!,
              awaySquadId: match.squadId,
              homeSquadAcceptedAt: null,
              homeSquadDeclinedAt: null,
              awaySquadAcceptedAt: match.homeSquadAcceptedAt,
              awaySquadDeclinedAt: match.homeSquadDeclinedAt,
              homeMinPlayers: match.awayMinPlayers,
              awayMinPlayers: match.homeMinPlayers,
              homeSharesLineup: match.awaySharesLineup,
              awaySharesLineup: match.homeSharesLineup ?? ORGANIZER_HANDOVER_PENDING_SHARES_LINEUP,
              homeLineupSource: match.awayLineupSource,
              awayLineupSource: match.homeLineupSource,
            } : {
              homeSquadAcceptedAt: null,
              homeSquadDeclinedAt: null,
              awaySharesLineup: match.awaySharesLineup ?? ORGANIZER_HANDOVER_PENDING_SHARES_LINEUP,
            }),
            ...(status === "draft" ? { status: "filling" as const } : {}),
            updatedAt: now,
          }).where(eq(matches.id, match.id));
          await recordEvent(tx, {
            kind: "organizer.account_deleted_handover",
            matchId: match.id,
            userId: args.userId,
            payload: { squadId: targetSquadId, newHostId: controller.userId },
          });
          const [named] = await tx
            .select({ displayName: profiles.displayName, userName: users.name })
            .from(users)
            .leftJoin(profiles, eq(profiles.userId, users.id))
            .where(eq(users.id, controller.userId));
          transferred.push({
            matchId: match.id,
            slug: match.slug,
            venueName: match.venueName,
            newHostId: controller.userId,
            newHostName: named?.displayName ?? named?.userName ?? "A squad manager",
          });
          organizerResolutions.delete(match.id);
          continue;
        }

        if (status === "draft" || canCancel(status)) {
          await tx.update(matches)
            .set({ status: "cancelled", cancelledAt: now, updatedAt: now })
            .where(eq(matches.id, match.id));
          await recordEvent(tx, {
            kind: "match.cancelled",
            matchId: match.id,
            userId: args.userId,
            payload: { reason: "organizer_account_deleted" },
          });
          cancelled.push({
            matchId: match.id,
            slug: match.slug,
            venueName: match.venueName,
            reason: organizerDeletionCancellationReason(),
            notifyUserIds: rows.filter(countsAsConfirmed)
              .flatMap((row) => (row.userId && row.userId !== args.userId ? [row.userId] : [])),
          });
        }
        organizerResolutions.delete(match.id);
        continue;
      }

      /**
       * **The squad filter is kept even though this is not a squad leave.** The match stays in
       * its squad, so an heir from outside it would hold a ball the members cannot discover or
       * take back — the orphan CB-7 exists to prevent, arriving through a third door.
       */
      const members = await tx.select({ userId: squadMembers.userId })
        .from(squadMembers).where(eq(squadMembers.squadId, match.squadId));

      const inSquad = squadHostCandidates(rows, members.map((row) => row.userId));
      const live = await userIdsWithAccounts(
        tx, inSquad.flatMap((candidate) => (candidate.userId ? [candidate.userId] : [])),
      );

      const nextHostId = await transferHostLocked(tx, {
        matchId: match.id,
        currentHostId: args.userId,
        candidates: inSquad.filter((c) => c.userId !== null && live.has(c.userId)),
        nomineeId: null,
        confirmedOnly: true,
        checkedInOnly: false,
        trigger: "squad_leave",
        now,
      });

      if (nextHostId) {
        const [named] = await tx
          .select({ displayName: profiles.displayName, userName: users.name })
          .from(users)
          .leftJoin(profiles, eq(profiles.userId, users.id))
          .where(eq(users.id, nextHostId));
        transferred.push({
          matchId: match.id,
          slug: match.slug,
          venueName: match.venueName,
          newHostId: nextHostId,
          newHostName: named?.displayName ?? named?.userName ?? "A squad member",
        });
        continue;
      }

      /**
       * `acceptsMatchActions` admits `live`; `assertCancellationAllowed` refuses it, because
       * calling off a game while it is being played is not a thing anybody may do. A live match
       * with no eligible heir is left alone — it stays hosted by the anonymised row and it
       * finishes. Consulted rather than re-derived, and the reasoning is `leave.ts`'s, where OG
       * found this ungated once already.
       */
      if (!canCancel(status)) continue;

      await tx.update(matches)
        .set({ status: "cancelled", cancelledAt: now, updatedAt: now })
        .where(eq(matches.id, match.id));
      await recordEvent(tx, {
        kind: "match.cancelled",
        matchId: match.id,
        userId: args.userId,
        payload: { reason: "account_deleted" },
      });
      cancelled.push({
        matchId: match.id,
        slug: match.slug,
        venueName: match.venueName,
        reason: accountDeletionCancellationReason(),
        /**
         * Collected here rather than by the caller, because after this transaction commits the
         * match is `cancelled` and the roster read would still work — but the *reason* to notify
         * is this event, and a caller re-deriving "who was confirmed" could disagree with what
         * was true when the decision was made.
         */
        notifyUserIds: rows.filter(countsAsConfirmed)
          .flatMap((row) => (row.userId && row.userId !== args.userId ? [row.userId] : [])),
      });
    }

    if (organizerResolutions.size > 0) {
      throw new ApiError("validation_failed", "An organiser-fixture choice named an unavailable fixture");
    }

    /**
     * **Leaving the roster of every match that has not happened yet — Codex New's blocker.**
     *
     * Anonymising kept `matchPlayers` so that history stays true, and that is right for a
     * match that happened. For one that has *not*, the same row keeps counting somebody who
     * cannot attend, RSVP or be reached: a squad plans around ten and nine turn up. It also
     * made them selectable as a host, which `userIdsWithAccounts` now refuses independently.
     *
     * **`acceptsMatchActions` is the line between the two**, exactly as it is in the hosted
     * loop above — finished and cancelled matches keep their rosters untouched, so attendance
     * and ratings are undisturbed.
     *
     * **The freed place is offered to the waitlist before the status is derived**, which is
     * `removePlayer`'s ordering and its reasoning: a locked match at its cap that loses one
     * confirmed player and promotes one has the same count it started with, and promoting
     * afterwards would derive `at_risk` from the momentary gap and tell the squad a ball is in
     * trouble because somebody closed their account.
     */
    const playing = await tx
      .select({ id: matchPlayers.id, matchId: matchPlayers.matchId })
      .from(matchPlayers)
      .where(eq(matchPlayers.userId, args.userId));

    for (const row of playing) {
      /**
       * **The same guard as the hosted loop, and this is the site that actually fired — CV-175.**
       *
       * **This loop is much wider than that one.** It walks every match the account was ever a
       * *player* in, so it reaches squads the person neither created nor controls. They need only
       * have RSVP'd once to a ball in a squad that was later suspended for the whole deletion to
       * throw *"Match not found"* — hosting nothing at all.
       *
       * That matters for the diagnosis: the reachable population is not "people with odd hosted
       * matches", it is **anyone who ever joined a match in a squad that has since gone inactive.**
       *
       * Skipping leaves the roster row untouched, which is what already happens for live and
       * terminal matches on the line below — the historical record stays true and the deletion
       * completes.
       */
      let loaded;
      try {
        loaded = await loadMatchForUpdate(tx, row.matchId);
      } catch (error) {
        if (!isSkippableMatchLoadFailure(error)) throw error;
        await recordSkippedMatch(tx, { userId: args.userId, matchId: row.matchId, scope: "roster" });
        continue;
      }
      const statusBefore = deriveStatus(loaded.facts, loaded.players, loaded.roles, now);
      // RSVP remains actionable during `live`, but roster deletion must not erase a checked-in
      // player's attendance or later rating eligibility. Only future actionable matches lose
      // the player; live and terminal matches preserve the anonymised historical row.
      if (!acceptsMatchActions(statusBefore) || statusBefore === "live") continue;

      await tx.delete(matchPlayers).where(eq(matchPlayers.id, row.id));
      await recordEvent(tx, {
        kind: "player.account_deleted",
        matchId: row.matchId,
        userId: args.userId,
        payload: { playerId: row.id },
      });
      await promoteFromWaitlist(tx, row.matchId, now);

      const after = await loadMatchForUpdate(tx, row.matchId);
      const statusAfter = deriveStatus(after.facts, after.players, after.roles, now);
      await applyStatusTransition(tx, {
        matchId: row.matchId,
        statusBefore,
        lockedAtBefore: loaded.facts.lockedAt,
        statusAfter,
        after,
        now,
      });
    }

    await tx.insert(events).values({
      kind: "account.deleted",
      matchId: null,
      userId: args.userId,
      payload: {
        squadDepartures,
        transferred: transferred.map((entry) => entry.matchId),
        cancelled: cancelled.map((entry) => entry.matchId),
      },
    });

    return { transferred, cancelled };
  });
}
