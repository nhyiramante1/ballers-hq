import { eq, isNull } from "drizzle-orm";
import type {
  BetterAuthOptions,
  DBAdapter,
  DBAdapterInstance,
  DBTransactionAdapter,
} from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { profiles, schema, users, type Db } from "@campus-ball/db";
import { profileSeed, type ProfileIdentity, type ProfileSeed } from "./model";
import { ensureLegacySquadMembership } from "../squad/bootstrap";
import type { DbLike } from "../match/repository";

export { profileDisplayName } from "./model";

const authSchema = {
  user: schema.users,
  session: schema.sessions,
  account: schema.accounts,
  verification: schema.verifications,
};

function profileIdentity(value: unknown): ProfileIdentity {
  if (typeof value !== "object" || value === null) {
    throw new Error("Better Auth created a user without returning a record");
  }
  const record = value as Record<string, unknown>;
  if (typeof record["id"] !== "string" || typeof record["email"] !== "string") {
    throw new Error("Better Auth created a user without an id or email");
  }
  const name = record["name"];
  if (name !== undefined && name !== null && typeof name !== "string") {
    throw new Error("Better Auth created a user with an invalid name");
  }
  return { id: record["id"], email: record["email"], name };
}

/** Adds the application profile write to the adapter currently inside a DB transaction. */
export function withProfileCreation(
  adapter: DBTransactionAdapter,
  insertProfile: (seed: ProfileSeed) => Promise<void>,
): DBTransactionAdapter {
  const create: DBTransactionAdapter["create"] = async <
    T extends Record<string, unknown>,
    R = T,
  >(input: {
    model: string;
    data: Omit<T, "id">;
    select?: string[];
    forceAllowId?: boolean;
  }): Promise<R> => {
    const created = await adapter.create<T, R>(input);
    if (input.model === "user") {
      await insertProfile(profileSeed(profileIdentity(created)));
    }
    return created;
  };

  return { ...adapter, create };
}

/** Application rows that must exist before a newly authenticated account can be used. */
export async function bootstrapApplicationUser(db: DbLike, seed: ProfileSeed): Promise<void> {
  await db.insert(profiles).values(seed);
  // Better Auth creates the OAuth account immediately after this user hook, inside this same
  // transaction. The explicit flag is narrower than allowing ordinary joins to bypass the
  // active-account lock that protects concurrent account deletion.
  await ensureLegacySquadMembership(db, seed.userId, { accountIsBeingCreated: true });
}

/**
 * Better Auth queues `user.create.after` hooks until after its transaction commits.
 * This adapter supplies a real Drizzle transaction and inserts the profile from the
 * transaction adapter's user create instead, keeping user + profile atomic.
 */
export function profileAwareDrizzleAdapter(db: Db): DBAdapterInstance {
  return (options: BetterAuthOptions): DBAdapter => {
    const base = drizzleAdapter(db, { provider: "pg", schema: authSchema })(options);

    const transaction: DBAdapter["transaction"] = async (callback) => db.transaction(
      async (tx) => {
        const transactionBase = drizzleAdapter(tx, {
          provider: "pg",
          schema: authSchema,
        })(options);
        const transactionAdapter = withProfileCreation(transactionBase, async (seed) => {
          await bootstrapApplicationUser(tx, seed);
        });
        return callback(transactionAdapter);
      },
    );

    const create: DBAdapter["create"] = async (input) => transaction(
      (transactionAdapter) => transactionAdapter.create(input),
    );

    return { ...base, create, transaction };
  };
}

export type BackfillCandidate = ProfileIdentity & { profileUserId: string | null };

export function planProfileBackfill(rows: readonly BackfillCandidate[]): ProfileSeed[] {
  return rows.filter((row) => row.profileUserId === null).map(profileSeed);
}

/** Safe to rerun: existing profiles are excluded and conflicts are ignored. */
export async function backfillMissingProfiles(db: Db): Promise<number> {
  const rows = await db.select({
    id: users.id,
    email: users.email,
    name: users.name,
    profileUserId: profiles.userId,
  }).from(users).leftJoin(profiles, eq(profiles.userId, users.id)).where(isNull(profiles.userId));
  const seeds = planProfileBackfill(rows);
  if (seeds.length === 0) return 0;

  const inserted = await db.insert(profiles).values(seeds).onConflictDoNothing()
    .returning({ userId: profiles.userId });
  return inserted.length;
}
