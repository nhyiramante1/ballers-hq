import { getDb } from "@campus-ball/db";
import type { Squad } from "@campus-ball/shared/contract";
import { orderMySquads } from "@campus-ball/shared/squad";
import { listMySquads } from "@/server/squad/membership";

/**
 * The squads you are in, for the server-rendered half of `/squads` — CV-68.
 *
 * **Read through the service rather than through `/api/squads`**, matching `loadHomeMatches`:
 * a server component fetching its own API route would pay a round trip to talk to itself and
 * would have to forward the session cookie to do it.
 *
 * Ordered here so the first paint is already right. The client half re-orders after a join with
 * the same function, which is the point of it living in `@campus-ball/shared/squad`.
 *
 * **`getDb()` lives in the default argument, not the body, and that is not a style choice.**
 * A default is evaluated only when the parameter is omitted, so an injected reader never touches
 * the database — with the call in the body, every test needed `DATABASE_URL` to inject a fake.
 * This is CV-57's route defect in miniature: `apnsSender()` was evaluated as an argument and
 * threw after the commit. I found that one in review and then wrote it again here, which is a
 * fair measure of how easy it is.
 */
export async function loadMySquads(
  userId: string,
  read: (userId: string) => Promise<Squad[]> = (id) => listMySquads(getDb(), id),
): Promise<Squad[]> {
  return orderMySquads(await read(userId));
}
