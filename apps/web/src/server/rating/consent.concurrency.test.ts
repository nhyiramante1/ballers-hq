import {
  createConcurrentTestDatabase,
  type ConcurrentTestClient,
  type ConcurrentTestDatabase,
} from "@campus-ball/db/concurrency-testing";
import {
  accounts,
  events,
  matchPlayers,
  matches,
  profiles,
  ratings,
  squadMembers,
  squads,
  users,
  venues,
  type Db,
} from "@campus-ball/db";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { ApiError } from "../errors";
import { blockUser } from "../moderation/service";
import { createPlayerService } from "../player/service";
import { submitRating } from "./service";

const NOW = new Date("2026-09-14T16:00:00.000Z");
const KICKOFF = new Date("2026-09-14T14:00:00.000Z");
const ROLLBACK = new Error("controlled transaction rollback");

type Deferred = {
  promise: Promise<void>;
  resolve: () => void;
};

type TransactionControl = {
  db: Db;
  reached: Promise<void>;
  release: () => void;
};

function deferred(): Deferred {
  let resolve = () => {};
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

async function beforeDeadline(promise: Promise<void>, label: string): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Timed out waiting for ${label}`)), 3_000);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function controlledTransaction(
  db: Db,
  outcome: "commit" | "rollback" = "commit",
): TransactionControl {
  const reached = deferred();
  const release = deferred();
  const controlled = new Proxy(db, {
    get(target, property) {
      if (property === "transaction") {
        return async (callback: (tx: unknown) => Promise<unknown>, config?: unknown) =>
          target.transaction(async (tx) => {
            const result = await callback(tx);
            reached.resolve();
            await release.promise;
            if (outcome === "rollback") throw ROLLBACK;
            return result;
          }, config as never);
      }
      const value = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  }) as Db;
  return { db: controlled, reached: reached.promise, release: release.resolve };
}

/**
 * Pauses the consent service immediately after its `SELECT ... FOR UPDATE` resolves and before its
 * UPDATE starts. Removing that explicit lock means this checkpoint is never reached, which makes
 * the opt-out-first ordering witness fail rather than accidentally passing on UPDATE's later lock.
 */
function controlledConsentLock(db: Db): TransactionControl {
  const reached = deferred();
  const release = deferred();

  const wrapQuery = (query: object, afterForUpdate = false): object => new Proxy(query, {
    get(target, property) {
      const value = Reflect.get(target, property, target);
      if (property === "for" && typeof value === "function") {
        return (...args: unknown[]) => wrapQuery(Reflect.apply(value, target, args), true);
      }
      if (property === "then" && afterForUpdate && typeof value === "function") {
        return (fulfilled: (result: unknown) => unknown, rejected: (error: unknown) => unknown) =>
          Reflect.apply(value, target, [
            async (result: unknown) => {
              reached.resolve();
              await release.promise;
              return fulfilled(result);
            },
            rejected,
          ]);
      }
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => {
        const result = Reflect.apply(value, target, args);
        return result && typeof result === "object"
          ? wrapQuery(result, afterForUpdate)
          : result;
      };
    },
  });

  const controlled = new Proxy(db, {
    get(target, property) {
      if (property === "transaction") {
        return async (callback: (tx: unknown) => Promise<unknown>, config?: unknown) =>
          target.transaction(
            async (tx) => callback(new Proxy(tx, {
              get(transaction, transactionProperty) {
                const value = Reflect.get(transaction, transactionProperty, transaction);
                if (transactionProperty !== "select" || typeof value !== "function") {
                  return typeof value === "function" ? value.bind(transaction) : value;
                }
                return (...args: unknown[]) => wrapQuery(Reflect.apply(value, transaction, args));
              },
            })),
            config as never,
          );
      }
      const value = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  }) as Db;

  return { db: controlled, reached: reached.promise, release: release.resolve };
}

async function backendPid(client: ConcurrentTestClient): Promise<number> {
  const [row] = await client.sql<{ pid: number }[]>`select pg_backend_pid()::int as pid`;
  if (!row) throw new Error("PostgreSQL client did not report a backend pid");
  return row.pid;
}

async function waitForLockWait(observer: ConcurrentTestClient, pid: number): Promise<void> {
  const deadline = Date.now() + 3_000;
  while (Date.now() < deadline) {
    const [row] = await observer.sql<{ waiting: boolean }[]>`
      select wait_event_type = 'Lock' as waiting
      from pg_stat_activity
      where pid = ${pid}
    `;
    if (row?.waiting) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`Backend ${pid} never entered a database lock wait`);
}

describe("cross-squad rating consent against concurrent PostgreSQL sessions", () => {
  let harness: ConcurrentTestDatabase;

  beforeEach(async () => {
    harness ??= await createConcurrentTestDatabase();
    await harness.reset();
  });

  afterAll(async () => {
    await harness?.close();
  });

  function inserted<T>(rows: T[], label: string): T {
    const [row] = rows;
    if (!row) throw new Error(`Failed to seed ${label}`);
    return row;
  }

  async function seedWorld(db: Db) {
    const rater = inserted(await db.insert(users).values({
      id: crypto.randomUUID(),
      name: "Rater",
      email: `rater-${crypto.randomUUID()}@example.com`,
      emailVerified: false,
    }).returning(), "rater");
    const ratee = inserted(await db.insert(users).values({
      id: crypto.randomUUID(),
      name: "Ratee",
      email: `ratee-${crypto.randomUUID()}@example.com`,
      emailVerified: false,
    }).returning(), "ratee");
    await db.insert(accounts).values([
      { id: crypto.randomUUID(), userId: rater.id, accountId: crypto.randomUUID(), providerId: "google" },
      { id: crypto.randomUUID(), userId: ratee.id, accountId: crypto.randomUUID(), providerId: "google" },
    ]);
    await db.insert(profiles).values([
      { userId: rater.id, displayName: "Rater" },
      { userId: ratee.id, displayName: "Ratee", allowCrossSquadRatings: true },
    ]);
    const home = inserted(await db.insert(squads).values({
      name: "Home",
      normalizedHandle: `home-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: rater.id,
    }).returning(), "home squad");
    const away = inserted(await db.insert(squads).values({
      name: "Away",
      normalizedHandle: `away-${crypto.randomUUID().slice(0, 8)}`,
      createdBy: ratee.id,
    }).returning(), "away squad");
    await db.insert(squadMembers).values([
      { squadId: home.id, userId: rater.id },
      { squadId: away.id, userId: ratee.id },
    ]);
    const venue = inserted(await db.insert(venues).values({
      name: "Concurrency Field",
      area: "Campus",
      lat: 42.93,
      lng: -85.58,
    }).returning(), "venue");
    const match = inserted(await db.insert(matches).values({
      slug: crypto.randomUUID().slice(0, 12),
      squadId: home.id,
      awaySquadId: away.id,
      awaySquadAcceptedAt: NOW,
      hostId: rater.id,
      venueId: venue.id,
      kickoffAt: KICKOFF,
      durationMin: 90,
      minPlayers: 2,
      status: "completed",
      lockedAt: new Date(KICKOFF.getTime() - 60 * 60_000),
      ratingsRevealAt: new Date(NOW.getTime() + 60 * 60_000),
    }).returning(), "match");
    const players = await db.insert(matchPlayers).values([
      {
        matchId: match.id,
        userId: rater.id,
        squadId: home.id,
        rsvp: "in",
        checkedInAt: KICKOFF,
      },
      {
        matchId: match.id,
        userId: ratee.id,
        squadId: away.id,
        rsvp: "in",
        checkedInAt: KICKOFF,
      },
    ]).returning();
    const rateePlayer = players.find((player) => player.userId === ratee.id);
    if (!rateePlayer) throw new Error("Failed to seed ratee player");
    return { match, rater, ratee, rateePlayer };
  }

  async function rating(client: ConcurrentTestClient, world: Awaited<ReturnType<typeof seedWorld>>) {
    return submitRating(client.db, {
      matchId: world.match.id,
      playerId: world.rateePlayer.id,
      raterId: world.rater.id,
      input: { stars: 4 },
      now: NOW,
    });
  }

  async function expectNoRating(db: Db, matchId: string): Promise<void> {
    expect(await db.select().from(ratings).where(eq(ratings.matchId, matchId))).toEqual([]);
    expect(await db.select().from(events).where(and(
      eq(events.matchId, matchId),
      eq(events.kind, "rating.submitted"),
    ))).toEqual([]);
  }

  it("refuses a rating that waits behind a committed opt-out", async () => {
    const seed = harness.client();
    const optOut = harness.client();
    const rater = harness.client();
    const observer = harness.client();
    const world = await seedWorld(seed.db);
    const controlled = controlledConsentLock(optOut.db);

    const optOutResult = createPlayerService(controlled.db)
      .update(world.ratee.id, { allowCrossSquadRatings: false });
    await beforeDeadline(controlled.reached, "the opt-out profile lock");
    const raterPid = await backendPid(rater);
    const ratingResult = rating(rater, world);
    const ratingRefusal = expect(ratingResult).rejects.toMatchObject({
      code: "forbidden",
      message: "This interaction is not available",
    } satisfies Partial<ApiError>);
    try {
      await waitForLockWait(observer, raterPid);
    } finally {
      controlled.release();
    }

    await expect(optOutResult).resolves.toMatchObject({ allowCrossSquadRatings: false });
    await ratingRefusal;
    await expectNoRating(seed.db, world.match.id);
  });

  it("keeps a rating that commits before the waiting opt-out", async () => {
    const seed = harness.client();
    const rater = harness.client();
    const optOut = harness.client();
    const observer = harness.client();
    const world = await seedWorld(seed.db);
    const controlled = controlledTransaction(rater.db);

    const ratingResult = rating({ ...rater, db: controlled.db }, world);
    await beforeDeadline(controlled.reached, "the uncommitted rating");
    const optOutPid = await backendPid(optOut);
    const optOutResult = createPlayerService(optOut.db)
      .update(world.ratee.id, { allowCrossSquadRatings: false });
    try {
      await waitForLockWait(observer, optOutPid);
    } finally {
      controlled.release();
    }

    await expect(ratingResult).resolves.toMatchObject({ stars: 4 });
    await expect(optOutResult).resolves.toMatchObject({ allowCrossSquadRatings: false });
    expect(await seed.db.select().from(ratings).where(eq(ratings.matchId, world.match.id)))
      .toHaveLength(1);
  });

  it.each(["rater_blocks_ratee", "ratee_blocks_rater"] as const)(
    "refuses a rating that waits behind a committed block: %s",
    async (direction) => {
      const seed = harness.client();
      const blocker = harness.client();
      const rater = harness.client();
      const observer = harness.client();
      const world = await seedWorld(seed.db);
      const controlled = controlledTransaction(blocker.db);
      const blockArgs = direction === "rater_blocks_ratee"
        ? { blockerId: world.rater.id, blockedUserId: world.ratee.id }
        : { blockerId: world.ratee.id, blockedUserId: world.rater.id };

      const blockResult = blockUser(controlled.db, blockArgs);
      await beforeDeadline(controlled.reached, "the uncommitted block");
      const raterPid = await backendPid(rater);
      const ratingResult = rating(rater, world);
      const ratingRefusal = expect(ratingResult).rejects.toMatchObject({
        code: "forbidden",
      } satisfies Partial<ApiError>);
      try {
        await waitForLockWait(observer, raterPid);
      } finally {
        controlled.release();
      }

      await expect(blockResult).resolves.toMatchObject({ blockedUserId: blockArgs.blockedUserId });
      await ratingRefusal;
      await expectNoRating(seed.db, world.match.id);
    },
  );

  it("admits the waiting rating when an opt-out rolls back", async () => {
    const seed = harness.client();
    const optOut = harness.client();
    const rater = harness.client();
    const observer = harness.client();
    const world = await seedWorld(seed.db);
    const controlled = controlledTransaction(optOut.db, "rollback");

    const optOutResult = createPlayerService(controlled.db)
      .update(world.ratee.id, { allowCrossSquadRatings: false });
    const optOutRollback = expect(optOutResult).rejects.toBe(ROLLBACK);
    await beforeDeadline(controlled.reached, "the uncommitted opt-out");
    const raterPid = await backendPid(rater);
    const ratingResult = rating(rater, world);
    try {
      await waitForLockWait(observer, raterPid);
    } finally {
      controlled.release();
    }

    await optOutRollback;
    await expect(ratingResult).resolves.toMatchObject({ stars: 4 });
    expect(await createPlayerService(seed.db).getMine(world.ratee.id))
      .toMatchObject({ allowCrossSquadRatings: true });
    expect(await seed.db.select().from(ratings).where(eq(ratings.matchId, world.match.id)))
      .toHaveLength(1);
  });
});
