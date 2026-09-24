import { getDb, pushTokens, type Db } from "@campus-ball/db";
import type { PushTokenRegistration, RegisterPushTokenInput } from "@campus-ball/shared/contract";

/**
 * Recording which devices a person can be reached on.
 *
 * This is the first half of CB-14 and deliberately the only half in this change: a send
 * path with no registered devices has nothing to send to, and building both at once would
 * mean neither could be exercised against the other.
 */

/**
 * The row a registration produces.
 *
 * Extracted from the write so the decision can be tested without a database — the same
 * reason CB-4 and CB-16 extracted theirs. It is small, and the point is not its size: the
 * `userId` reassignment below is the whole privacy behaviour of this feature, and it should
 * be assertable somewhere other than in a comment.
 */
export function pushTokenRow(args: {
  userId: string;
  input: RegisterPushTokenInput;
  now: Date;
  clientBuild?: string | null;
}): { userId: string; token: string; platform: "ios" | "android"; clientBuild: string | null; lastSeenAt: Date } {
  return {
    userId: args.userId,
    token: args.input.token,
    platform: args.input.platform,
    clientBuild: args.clientBuild ?? null,
    lastSeenAt: args.now,
  };
}

/**
 * Registers a device, keyed on the **token** rather than the user.
 *
 * **The conflict target is the thing to get right, and it is not obvious.** A device token
 * outlives whoever is signed in on it: sign out, hand the phone to a teammate, let them
 * sign in, and the same token now belongs to a different person. Keyed on `userId` — or
 * inserted without a conflict clause at all — the previous owner stays attached to that
 * device and their reminders arrive on somebody else's lock screen. `schema.ts` already
 * declares `token` unique for this reason; this respects it rather than working around it.
 *
 * So the update sets `userId` too. That line is the feature, not housekeeping.
 *
 * Idempotent by construction: registering the same token twice is one row with a refreshed
 * `lastSeenAt`, which is what a client re-registering on every launch will do.
 */
export async function registerPushToken(
  db: Db = getDb(),
  args: { userId: string; input: RegisterPushTokenInput; now?: Date; clientBuild?: string | null },
): Promise<PushTokenRegistration> {
  const row = pushTokenRow({
    userId: args.userId, input: args.input, now: args.now ?? new Date(),
    clientBuild: args.clientBuild,
  });
  await db
    .insert(pushTokens)
    .values(row)
    .onConflictDoUpdate({
      target: pushTokens.token,
      set: {
        userId: row.userId, platform: row.platform, clientBuild: row.clientBuild,
        lastSeenAt: row.lastSeenAt,
      },
    });
  return {
    token: row.token,
    platform: row.platform,
    lastSeenAt: row.lastSeenAt.toISOString(),
  };
}
