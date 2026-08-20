import { and, asc, eq, inArray } from "drizzle-orm";
import {
  accounts,
  events,
  matchPlayers,
  matches,
  profiles,
  squadMembers,
  squads,
  users,
  type Db,
} from "@campus-ball/db";
import { acceptsMatchActions } from "@campus-ball/shared/match-rules";
import { LEGACY_SQUAD_HANDLE } from "@campus-ball/shared/squad";
import type { LeaveSquadOutcome } from "@campus-ball/shared";
import { ApiError } from "../errors";
import { loadMatchForUpdate, recordEvent, type DbLike } from "../match/repository";
import { deriveStatus } from "../match/state";
import { transferHostLocked, type HostCandidate } from "../match/host";
import { assertCancellationAllowed } from "../qstash/service";

/**
 * Leaving a squad, and what happens to the balls you were hosting.
 *
 * **The most correctness-critical path in CB-28**, because it is the only one that changes
 * other people's evening. The brief: leaving is self-service, and a departing host's future
 * matches transfer to the most reliable confirmed current member, or are cancelled if nobody
 * is eligible — never silently either way.
 */

/**
 * Who may inherit a match when its host leaves the squad.
 *
 * **The squad filter is the part `transferHostLocked` cannot do**, and the reason this
 * function exists. That helper picks the most reliable confirmed player, which is right when
 * a host drops out of a match — but a squad leave carries a constraint it knows nothing
 * about: **the nominee must still be in the squad.** Without this, leaving could hand a
 * squad's match to somebody outside it, who would then hold a match they cannot discover and
 * the members cannot take back.
 *
 * **What actually excludes the leaver is `eligibleHostCandidates`, not the read ordering.**
 * An earlier version of this docblock claimed the opposite — that reading the membership list
 * after the delete is what keeps the leaver out of the pool — and a mutation disproved it:
 * moving the read *before* the delete changes no test, because `transferHostLocked` already
 * drops `candidate.userId === currentHostId`. The ordering is still right, and it is
 * defensive rather than load-bearing: it keeps one source of truth for "who is left". Stated
 * accurately because a comment claiming a protection the line does not provide is worse than
 * no comment — the next person removes the real guard believing this one covers it.
 */
export function squadHostCandidates(
  candidates: readonly HostCandidate[],
  remainingMemberIds: readonly string[],
): HostCandidate[] {
  const members = new Set(remainingMemberIds);
  return candidates.filter((candidate) =>
    candidate.userId !== null && members.has(candidate.userId));
}

/**
 * Why a match was called off, in words a player will read.
 *
 * The brief requires a human-readable reason rather than a status change, because the people
 * affected did nothing and are owed an explanation. A function rather than a literal so the
 * wording lives in one place for the notification path CB-14 is building.
 */
/**
 * Whether a match may be called off, asked of the same function the direct cancel route uses.
 *
 * Wrapped as a predicate rather than reimplemented: `assertCancellationAllowed` throws, and a
 * loop needs a boolean. Calling it and catching keeps **one** definition of when a match can
 * be cancelled, which is the whole point — a second copy here is how the two paths would
 * drift apart again the next time either changed.
 */
function canCancel(status: string): boolean {
  try {
    assertCancellationAllowed(status);
    return true;
  } catch {
    return false;
  }
}

export function squadLeaveCancellationReason(): string {
  return "The host left the squad and nobody else was confirmed to take it on.";
}

export type SquadDeparture = {
  remainingMemberIds: string[];
  newOwnerId: string | null;
  archived: boolean;
};

/** Remove a membership and apply the owner-approved succession rule under one squad lock. */
export async function removeSquadMembershipLocked(
  tx: DbLike,
  args: { squadId: string; userId: string; now: Date; allowLegacyDeparture?: boolean },
): Promise<SquadDeparture> {
  const [squad] = await tx
    .select({
      id: squads.id,
      normalizedHandle: squads.normalizedHandle,
      createdBy: squads.createdBy,
      archivedAt: squads.archivedAt,
    })
    .from(squads)
    .where(eq(squads.id, args.squadId))
    .for("update");
  if (!squad) throw new ApiError("squad_not_found", "Squad not found");
  if (!args.allowLegacyDeparture && squad.normalizedHandle === LEGACY_SQUAD_HANDLE) {
    throw new ApiError("validation_failed", "You cannot leave the squad everyone starts in.");
  }

  const removed = await tx.delete(squadMembers).where(and(
    eq(squadMembers.squadId, args.squadId),
    eq(squadMembers.userId, args.userId),
  )).returning({ id: squadMembers.id });
  if (removed.length === 0) {
    throw new ApiError("not_a_squad_member", "You are not in this squad");
  }

  const remaining = await tx
    .select({ userId: squadMembers.userId, joinedAt: squadMembers.joinedAt })
    .from(squadMembers)
    .where(and(
      eq(squadMembers.squadId, args.squadId),
      inArray(squadMembers.userId, tx.select({ userId: accounts.userId }).from(accounts)),
    ))
    .orderBy(asc(squadMembers.joinedAt), asc(squadMembers.userId));
  const remainingMemberIds = remaining.map((row) => row.userId);

  let newOwnerId: string | null = null;
  let archived = false;
  const successor = remaining[0];
  if (!successor) {
    archived = true;
    await tx.update(squads).set({ archivedAt: squad.archivedAt ?? args.now })
      .where(eq(squads.id, args.squadId));
  } else if (!remainingMemberIds.includes(squad.createdBy)) {
    // Also repairs a squad left behind by an older deployment where the owner had already
    // departed but `createdBy` was not updated.
    newOwnerId = successor.userId;
    await tx.update(squads).set({ createdBy: successor.userId })
      .where(eq(squads.id, args.squadId));
  }

  return { remainingMemberIds, newOwnerId, archived };
}

/**
 * Removes the membership and resolves every future match the leaver was hosting.
 *
 * **One transaction.** Membership is deleted first so `remainingMemberIds` is read from the
 * same state the transfers are decided against. That ordering is tidiness rather than a
 * guard — see `squadHostCandidates`, where a mutation showed the leaver is actually excluded
 * by `eligibleHostCandidates` and not by this sequence.
 *
 * **Only unfinished matches are touched.** A played match is history — transferring or
 * cancelling it would rewrite what happened, and the brief is explicit that existing
 * attendance and ratings never move when membership changes. Nothing here removes the leaver
 * from any roster either: they keep the matches they joined, exactly as the brief requires.
 *
 * **QStash reminders are deliberately not cancelled inside the transaction.** The caller does
 * it afterwards from `cancelledMatchIds`, exactly as `cancelMatch` does, because a reminder
 * cancelled inside a transaction that then rolls back cannot be restored. The opposite
 * failure — a rolled-back cancel leaving reminders live for a match that still exists — is
 * the harmless direction.
 */
export async function leaveSquad(
  db: Db,
  args: { squadId: string; userId: string; now?: Date },
): Promise<LeaveSquadOutcome> {
  const now = args.now ?? new Date();

  return db.transaction(async (tx) => {
    /**
     * **The legacy squad cannot be left — CV-67.**
     *
     * Migration 0001 backfills every pre-squads player and match onto it, and `visibleToViewer`
     * admits a match by squad, by roster or by hosting. So leaving it hides **every match you
     * are not personally on** — on today's data, where one squad holds everybody, that empties
     * the home screen down to your own games. The person would experience it as the app losing
     * their squad's history.
     *
     * **It was unreachable until tonight and is not any more.** Nothing rendered a leave control,
     * so the hazard was theoretical; the squad surface is what gives it a button, which is why
     * the guard lands before the control rather than after it.
     *
     * **Resolved by handle, not by name.** `LEGACY_SQUAD_HANDLE` is derived from
     * `LEGACY_SQUAD_NAME` and migration 0001 contains the same string as a SQL literal, with
     * `legacy-squad.test.ts` pinning the two together. Matching on the display name would break
     * the day CV-45's rename happens, which is the whole distinction that row exists to record:
     * the name is mutable data, the handle is an identifier.
     *
     * **`validation_failed` rather than a dedicated code.** `squad_leave_blocked` was drafted and
     * dropped by the owner on 2026-08-16, because at the time nothing could throw it — leaving
     * was self-service and the host case resolved by transfer-or-cancel. **This is the case that
     * makes that reasoning expire**, but `contract.ts` is frozen and a new code buys a better
     * name for a refusal that already reads clearly. Worth revisiting if a second reason to
     * refuse a leave ever appears.
     */
    const departure = await removeSquadMembershipLocked(tx, { ...args, now });
    const { remainingMemberIds } = departure;

    const hosted = await tx
      .select({ id: matches.id, slug: matches.slug })
      .from(matches)
      .where(and(eq(matches.squadId, args.squadId), eq(matches.hostId, args.userId)));

    const transferred: LeaveSquadOutcome["transferred"] = [];
    const cancelled: LeaveSquadOutcome["cancelled"] = [];

    for (const match of hosted) {
      const loaded = await loadMatchForUpdate(tx, match.id);
      const status = deriveStatus(loaded.facts, loaded.players, loaded.roles, now);
      /**
       * Skipped for two different reasons that happen to share a predicate.
       *
       * `completed`, `settled` and `cancelled` are history, and the brief is explicit that
       * existing attendance and ratings never move when membership changes — transferring or
       * cancelling one would rewrite what happened rather than resolve anything.
       *
       * **`draft` is skipped on its own merits, and this is a decision rather than a
       * consequence.** An unpublished draft is visible only to its host, so there is nobody
       * to disappoint and nothing to announce; handing it to another member would give them a
       * half-written match they never made, and cancelling it would be theatre for an
       * audience of nobody. It stays with the person who left, invisible, exactly as it was.
       */
      if (!acceptsMatchActions(status)) continue;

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

      const nextHostId = await transferHostLocked(tx, {
        matchId: match.id,
        currentHostId: args.userId,
        candidates: squadHostCandidates(rows, remainingMemberIds),
        nomineeId: null,
        confirmedOnly: true,
        checkedInOnly: false,
        trigger: "squad_leave",
        now,
      });

      if (nextHostId) {
        /**
         * A name, not an id. The outcome exists so the leaver can be told who now holds the
         * ball, and `newHostName` rendering a UUID would be worse than saying nothing.
         * `profiles.displayName` first, falling back to the account name — the same order
         * `toPlayerSummary` uses, so the two surfaces cannot disagree about what somebody is
         * called.
         */
        const [named] = await tx
          .select({ displayName: profiles.displayName, userName: users.name })
          .from(users)
          .leftJoin(profiles, eq(profiles.userId, users.id))
          .where(eq(users.id, nextHostId));
        transferred.push({
          matchId: match.id,
          slug: match.slug,
          newHostName: named?.displayName ?? named?.userName ?? "A squad member",
        });
        continue;
      }

      /**
       * **The direct cancel path's rule, consulted rather than re-derived.**
       *
       * `acceptsMatchActions` admits `live` — correctly, because the server still accepts an
       * RSVP right up to `matchEndsAt`. Cancelling is a different question with a different
       * answer: `assertCancellationAllowed` refuses `live` outright, because calling off a
       * game while it is being played is not a thing a host may do. Without this check the
       * leave path would cancel a match under the people playing it, while the same host
       * pressing cancel a second earlier was refused — the same rule enforced in one path and
       * not another, which is the shape this file's own docblocks warn about. Found by OG
       * reviewing `fcce2ed` after I committed it ungated.
       *
       * A live match with no eligible heir is therefore **left alone**: it stays hosted by
       * the person who left, and it finishes. That is the only honest option — the game is
       * happening, somebody has to hold it until it ends, and the brief's concern is future
       * matches rather than one already in progress. It appears in neither outcome list,
       * because neither happened.
       */

      if (!canCancel(status)) continue;

      await tx.update(matches)
        .set({ status: "cancelled", cancelledAt: now, updatedAt: now })
        .where(eq(matches.id, match.id));
      await recordEvent(tx, {
        kind: "match.cancelled",
        matchId: match.id,
        userId: args.userId,
        payload: { reason: "squad_leave" },
      });
      cancelled.push({
        matchId: match.id,
        slug: match.slug,
        reason: squadLeaveCancellationReason(),
      });
    }

    /**
     * Inserted directly rather than through `recordEvent`, which takes a required `matchId`
     * because every other event in this codebase belongs to a match. This one belongs to a
     * squad, and `events.match_id` is nullable in the schema for exactly that case. Recorded
     * because the board's rule is that history is derived from the log: a rejoin later should
     * be able to tell that this person left rather than never joined.
     */
    await tx.insert(events).values({
      kind: "squad.left",
      matchId: null,
      userId: args.userId,
      payload: {
        squadId: args.squadId,
        newOwnerId: departure.newOwnerId,
        archived: departure.archived,
        transferred: transferred.map((entry) => entry.matchId),
        cancelled: cancelled.map((entry) => entry.matchId),
      },
    });

    return { transferred, cancelled };
  });
}

/**
 * Matches whose reminders the caller must cancel, outside the transaction.
 *
 * Separated so the caller cannot forget: a cancelled match with live reminders sends "your
 * ball is in 2 hours" for a game that was called off, which is the single most damaging
 * notification this product could send.
 */
export function cancelledMatchIds(outcome: LeaveSquadOutcome): string[] {
  return outcome.cancelled.map((entry) => entry.matchId);
}
