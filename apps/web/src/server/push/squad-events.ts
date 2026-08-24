import type { Db } from "@campus-ball/db";
import type { SquadVisibility } from "@campus-ball/shared";
import type { ApnsSender } from "./apns";
import { sendAppNotification } from "./transactional";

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
  }, { requiresMatchOptIn: false });
}
