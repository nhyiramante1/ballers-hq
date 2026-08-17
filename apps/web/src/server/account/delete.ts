import { and, eq } from "drizzle-orm";
import { z } from "zod";
import {
  accounts,
  events,
  matchPlayers,
  matches,
  profiles,
  pushTokens,
  sessions,
  squadMembers,
  users,
  venues,
  type Db,
} from "@campus-ball/db";
import { acceptsMatchActions, countsAsConfirmed } from "@campus-ball/shared/match-rules";
import { ApiError } from "../errors";
import { loadMatchForUpdate, recordEvent } from "../match/repository";
import { deriveStatus } from "../match/state";
import { transferHostLocked } from "../match/host";
import { squadHostCandidates } from "../squad/leave";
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
 * ## What is deliberately not decided here
 *
 * **`squadMembers` rows are left in place**, because no sub-decision covers them and removing
 * somebody from squads is a visible change to other people's screens. The tombstone renders
 * there exactly as it does on a roster. Raised rather than chosen — see the board entry.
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
 * The response shape, declared **here rather than in `packages/shared/src/contract.ts`**.
 *
 * That file is frozen and a change to it needs the owner's explicit decision, not a
 * workaround. Nothing in this branch requires one: `routes.me` already exists, `DELETE` needs
 * no input schema, and the only consumer of the outcome is the confirmation screen, which is a
 * separate branch. **When that screen lands the schema should move to the contract**, where
 * `leaveSquadOutcomeSchema` sets the precedent — and that move is the moment to ask.
 *
 * Parsing on the way out anyway, so the route keeps the same discipline as every other one.
 */
export const deleteAccountOutcomeSchema = z.object({
  transferred: z.array(z.object({
    matchId: z.string(),
    slug: z.string(),
    venueName: z.string(),
    newHostId: z.string(),
    newHostName: z.string(),
  })),
  cancelled: z.array(z.object({
    matchId: z.string(),
    slug: z.string(),
    venueName: z.string(),
    reason: z.string(),
    notifyUserIds: z.array(z.string()),
  })),
});

export type DeleteAccountOutcome = {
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
export function cancelledMatchIds(outcome: DeleteAccountOutcome): string[] {
  return outcome.cancelled.map((entry) => entry.matchId);
}

function canCancel(status: string): boolean {
  try {
    assertCancellationAllowed(status);
    return true;
  } catch {
    return false;
  }
}

export async function deleteAccount(
  db: Db,
  args: { userId: string; now?: Date },
): Promise<DeleteAccountOutcome> {
  const now = args.now ?? new Date();
  return db.transaction(async (tx) => {
    const [existing] = await tx.select({ id: users.id }).from(users)
      .where(eq(users.id, args.userId));
    if (!existing) throw new ApiError("not_found", "Account not found");

    const hosted = await tx
      .select({
        id: matches.id,
        slug: matches.slug,
        squadId: matches.squadId,
        venueName: venues.name,
      })
      .from(matches)
      .innerJoin(venues, eq(venues.id, matches.venueId))
      .where(eq(matches.hostId, args.userId));

    const transferred: DeleteAccountOutcome["transferred"] = [];
    const cancelled: DeleteAccountOutcome["cancelled"] = [];

    for (const match of hosted) {
      const loaded = await loadMatchForUpdate(tx, match.id);
      const status = deriveStatus(loaded.facts, loaded.players, loaded.roles, now);
      /**
       * The same predicate `leave.ts` skips on, for the same two reasons: terminal statuses
       * are history and moving them would rewrite what happened, and a `draft` is visible only
       * to its host — there is nobody to disappoint and nothing to announce. A draft stays with
       * the anonymised row, invisible, exactly as it was.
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

      /**
       * **The squad filter is kept even though this is not a squad leave.** The match stays in
       * its squad, so an heir from outside it would hold a ball the members cannot discover or
       * take back — the orphan CB-7 exists to prevent, arriving through a third door.
       */
      const members = await tx.select({ userId: squadMembers.userId })
        .from(squadMembers).where(eq(squadMembers.squadId, match.squadId));

      const nextHostId = await transferHostLocked(tx, {
        matchId: match.id,
        currentHostId: args.userId,
        candidates: squadHostCandidates(rows, members.map((row) => row.userId)),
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

    // The identity. `image` is the only one of the three the schema lets us null.
    await tx.update(users).set({
      name: TOMBSTONE_NAME,
      email: anonymisedEmail(args.userId),
      emailVerified: false,
      image: null,
      updatedAt: now,
    }).where(eq(users.id, args.userId));

    // The name every roster actually renders, plus the one social handle a profile carries.
    await tx.update(profiles).set({ displayName: TOMBSTONE_NAME, snapHandle: null })
      .where(eq(profiles.userId, args.userId));

    /**
     * **All three are explicit, and that is the correction.** `accounts` holds the Google
     * `sub` and is what severs the identity. `sessions` and `pushTokens` cascade from a
     * `users` delete that never happens here, so without these two lines the person stays
     * signed in and keeps receiving notifications for a squad they have left.
     */
    await tx.delete(accounts).where(eq(accounts.userId, args.userId));
    await tx.delete(sessions).where(eq(sessions.userId, args.userId));
    await tx.delete(pushTokens).where(eq(pushTokens.userId, args.userId));

    await tx.insert(events).values({
      kind: "account.deleted",
      matchId: null,
      userId: args.userId,
      payload: {
        transferred: transferred.map((entry) => entry.matchId),
        cancelled: cancelled.map((entry) => entry.matchId),
      },
    });

    return { transferred, cancelled };
  });
}
