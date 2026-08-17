import { playerSummarySchema, updateProfileInput } from "@campus-ball/shared";
import { getDb } from "@campus-ball/db";
import { apiResponse, parseJson, requireUserId } from "@/server/http";
import { deleteAccount, deleteAccountOutcomeSchema } from "@/server/account/delete";
import { notifyAccountDeletion } from "@/server/account/notify";
import { apnsSender } from "@/server/push/runtime";
import { createPlayerService } from "@/server/player/service";

export async function GET(request: Request) {
  return apiResponse(async () => {
    const userId = await requireUserId(request);
    return playerSummarySchema.parse(await createPlayerService().get(userId));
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
    return playerSummarySchema.parse(await createPlayerService().update(userId, input));
  });
}

/**
 * CV-57. Deleting your account.
 *
 * **`DELETE` on the resource the session already identifies**, so — as with `PATCH` above —
 * nobody can delete anybody else's account through this route because the route cannot express
 * it. No body, no path parameter, nothing to disagree with the session.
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
    const outcome = await deleteAccount(getDb(), { userId });
    await notifyAccountDeletion(getDb(), apnsSender(), outcome);
    return deleteAccountOutcomeSchema.parse(outcome);
  });
}
