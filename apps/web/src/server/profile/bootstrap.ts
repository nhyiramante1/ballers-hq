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
import type { DbLike } from "../match/repository";
import { containsObjectionableName } from "../moderation/name-filter";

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

function moderatedAccountWrite(
  model: string,
  data: Record<string, unknown>,
): Record<string, unknown> {
  if (model !== "user" || typeof data["name"] !== "string") return data;
  const candidate = data["name"].trim();
  if (candidate && !containsObjectionableName(candidate)) {
    return candidate === data["name"] ? data : { ...data, name: candidate };
  }

  // A create has email available, so preserve a safe identity when possible. Better Auth's
  // update-user path need not carry email; in that case the neutral fallback is deliberate.
  const email = typeof data["email"] === "string" ? data["email"] : "";
  const localPart = email.split("@", 1)[0]?.trim();
  const fallback = localPart && !containsObjectionableName(localPart) ? localPart : "Player";
  return { ...data, name: fallback };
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
    const created = await adapter.create<T, R>({
      ...input,
      data: moderatedAccountWrite(input.model, input.data) as Omit<T, "id">,
    });
    if (input.model === "user") {
      await insertProfile(profileSeed(profileIdentity(created)));
    }
    return created;
  };

  const update: DBTransactionAdapter["update"] = async <T>(input: {
    model: string;
    where: Parameters<DBTransactionAdapter["update"]>[0]["where"];
    update: Record<string, unknown>;
  }): Promise<T | null> => adapter.update<T>({
    ...input,
    update: moderatedAccountWrite(input.model, input.update),
  });

  const updateMany: DBTransactionAdapter["updateMany"] = async (input) => adapter.updateMany({
    ...input,
    update: moderatedAccountWrite(input.model, input.update),
  });

  return { ...adapter, create, update, updateMany };
}

/** Application rows that must exist before a newly authenticated account can be used. */
export async function bootstrapApplicationUser(db: DbLike, seed: ProfileSeed): Promise<void> {
  await db.insert(profiles).values(seed);
}

/**
 * Better Auth queues `user.create.after` hooks until after its transaction commits.
 * This adapter supplies a real Drizzle transaction and inserts the profile from the
 * transaction adapter's user create instead, keeping user + profile atomic.
 */
export function profileAwareDrizzleAdapter(db: Db): DBAdapterInstance {
  return (options: BetterAuthOptions): DBAdapter => {
    const base = drizzleAdapter(db, { provider: "pg", schema: authSchema })(options);

    // Better Auth may update the account row outside its create transaction (for example,
    // provider sync or the public update-user endpoint), so the outer adapter needs the same
    // boundary as the transaction adapter below.
    const update: DBAdapter["update"] = async <T>(input: {
      model: string;
      where: Parameters<DBAdapter["updateMany"]>[0]["where"];
      update: Record<string, unknown>;
    }): Promise<T | null> => base.update<T>({
      ...input,
      update: moderatedAccountWrite(input.model, input.update),
    });
    const updateMany: DBAdapter["updateMany"] = async (input) => base.updateMany({
      ...input,
      update: moderatedAccountWrite(input.model, input.update),
    });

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

    return { ...base, create, update, updateMany, transaction };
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
