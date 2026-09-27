import {
  deleteAccountInputSchema,
  deleteAccountOutcomeSchema,
  myProfileSchema,
  updateProfileInput,
} from "@campus-ball/shared";
import { getDb } from "@campus-ball/db";
import { apiResponse, parseJson, parseOptionalJson, requireUserId } from "@/server/http";
import { cancelledMatchIds, deleteAccount } from "@/server/account/delete";
import { notifyAccountDeletion } from "@/server/account/notify";
import { apnsSender, bestEffortApnsSender } from "@/server/push/runtime";
import { flushPendingModeNotifications } from "@/server/push/transactional";
import { qstashClientFromEnv } from "@/server/qstash/client";
import { cancelScheduledMatchReminders } from "@/server/qstash/service";
import { createPlayerService } from "@/server/player/service";

function supportsAppMode(request: Request): boolean {
  const value = request.headers.get("X-Client-Build");
  if (value === null) return false;
  const build = Number(value);
  return Number.isInteger(build) && build >= 20;
}

export async function GET(request: Request) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    return myProfileSchema.parse(await createPlayerService().getMine(
      userId, supportsAppMode(request),
    ));
  });
}

/**
 * CB-31. Editing your own profile.
 *
 * **`PATCH` rather than `PUT`, and the verb is the contract here**: every field is optional
 * and an omitted one means *leave it alone*. A `PUT` would promise the opposite — replace the
 * resource — so a settings screen sending one changed field would be asking, by the verb, to
 * blank the rest.
 *
 * **The subject is the session user and there is no path parameter to disagree with it.**
 * Nobody can edit anybody else's profile through this route because the route cannot express
 * it, which is a stronger guarantee than a check that has to be right.
 */
export async function PATCH(request: Request) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    const input = await parseJson(request, updateProfileInput);
    const db = getDb();
    const profile = await createPlayerService(db).update(
      userId, input, supportsAppMode(request),
    );
    if (input.appMode !== undefined) {
      await flushPendingModeNotifications(db, bestEffortApnsSender(), userId, input.appMode);
    }
    return myProfileSchema.parse(profile);
  });
}

/**
 * CV-57. Deleting your account.
 *
 * **`DELETE` on the resource the session already identifies**, so — as with `PATCH` above —
 * nobody can delete anybody else's account through this route because the route cannot express
 * it. The optional body resolves only fixtures already owned by that session user; it never names
 * the account being deleted. A bodyless Build 19 request remains valid and means "use the safe
 * automatic fallback".
 *
 * **It returns what it did rather than an acknowledgement.** A deletion can transfer somebody
 * else's match or call one off, and the person who caused it is entitled to see which. That is
 * the same argument `leaveSquadOutcomeSchema` was created for.
 *
 * **Notification happens after the transaction commits and cannot fail it.** The durable change
 * is the promise being kept; telling people is best-effort on top of it, and a failed APNs call
 * must not surface as a failed deletion to somebody whose account is already gone.
 */
export async function DELETE(request: Request) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    /**
     * **Resolved before the deletion, and the ordering is the whole fix.** `apnsSender()`
     * throws by design when APNs is configured and `APNS_ENVIRONMENT` is missing or
     * misspelled — the board chose explicit-or-nothing so a broken deploy cannot look
     * healthy. Evaluated as an argument *after* `deleteAccount`, that choice turned one
     * environment typo into an irreversible deletion reported as a failure, and what somebody
     * does with a failure is try it again. Found by OG reviewing `f6832ef`.
     *
     * Failing here instead costs nothing: no row has changed, the 500 is honest, and a retry
     * succeeds. **The identical composition was found and fixed one route away** —
     * `webhooks/qstash/reminder/route.ts`, where Codex New found it by making this function
     * throw — and that route's `send-guard.test.ts` is the model for `delete-guard.test.ts`.
     */
    const sender = apnsSender();
    const qstash = qstashClientFromEnv();
    const db = getDb();
    // Build 19 sends a bodyless DELETE. That remains the owner's explicit "do nothing"
    // answer and follows the automatic first-accepting-squad fallback.
    const input = await parseOptionalJson(request, deleteAccountInputSchema, {
      organizerFixtures: [],
    });
    const outcome = await deleteAccount(db, { userId, organizerFixtures: input.organizerFixtures });
    await Promise.allSettled(
      cancelledMatchIds(outcome).map((matchId) =>
        cancelScheduledMatchReminders(db, qstash, matchId)),
    );
    /**
     * **Caught here as well as inside, and the redundancy is deliberate.**
     * `notifyAccountDeletion` guards every call it makes, but a route that *relies* on a
     * callee's internal discipline for a guarantee this strong is one refactor away from
     * losing it. After the commit the account is gone; nothing downstream may report
     * otherwise. `delete-guard.test.ts` asserts this by making the notifier reject outright —
     * it caught this hole rather than confirming it was closed.
     */
    await notifyAccountDeletion(db, sender, outcome).catch(() => undefined);
    /**
     * **Parsed against the contract's shape, which is narrower than the service's on purpose.**
     * The internal outcome also carries `newHostId` and `notifyUserIds` — the user ids of
     * everybody confirmed on a cancelled match. Zod strips what the schema does not declare, so
     * this line is what stops an account-deletion endpoint handing that list back to its caller.
     */
    return deleteAccountOutcomeSchema.parse(outcome);
  });
}
