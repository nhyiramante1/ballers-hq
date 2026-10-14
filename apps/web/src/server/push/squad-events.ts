import type { Db } from "@campus-ball/db";
import type { SquadVisibility } from "@campus-ball/shared";
import type { ApnsSender } from "./apns";
import type { SquadJoinNotice } from "../squad/membership";
import { sendAppNotification, type PushDeliveryResult } from "./transactional";

/** Best-effort member notice after a visibility change has committed. */
export async function notifySquadVisibilityChanged(
  db: Db,
  sender: ApnsSender | null,
  args: {
    memberIds: readonly string[];
    squadName: string;
    visibility: SquadVisibility;
  },
): Promise<void> {
  await sendAppNotification(db, sender, args.memberIds, {
    title: `${args.squadName} is now ${args.visibility}`,
    body: args.visibility === "private"
      ? "New members now need an invitation. Existing members stay in the squad."
      : "The squad can now be found in search and joined immediately.",
    url: "/squads",
  }, { category: "squad_admin" });
}

/**
 * **"X joined your squad" — owner, 2026-10-01, to every member.** The recipients were settled
 * inside the joining transaction (`squadJoinNotice`); this only delivers, after commit.
 *
 * Unlike the visibility notice, this one **respects the Match notifications switch**: it is the
 * app's only notification setting ("important match updates and kickoff reminders"), and someone
 * who has turned it off has asked for quiet, which a social ping should not override.
 * `/squads` is one of the two routes installed builds accept from a push.
 */
export async function notifySquadMemberJoined(
  db: Db,
  sender: ApnsSender | null,
  notice: SquadJoinNotice,
): Promise<PushDeliveryResult> {
  return sendAppNotification(db, sender, notice.memberIds, {
    title: notice.squadName,
    body: `${notice.joinerName} joined the squad.`,
    url: "/squads",
  }, { category: "squad_admin" });
}
