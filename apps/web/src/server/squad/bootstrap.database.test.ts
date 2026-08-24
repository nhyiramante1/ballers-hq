import { createTestDatabase, type TestDatabase } from "@campus-ball/db/testing";
import { accounts, squadMembers, squads, users } from "@campus-ball/db";
import { LEGACY_SQUAD_HANDLE, LEGACY_SQUAD_NAME } from "@campus-ball/shared/squad";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import {
  auditLegacySquadMemberships,
  backfillLegacySquadMemberships,
  ensureLegacySquadMembership,
} from "./bootstrap";

describe("legacy squad membership against a real database", () => {
  let harness: TestDatabase;

  beforeEach(async () => {
    harness ??= await createTestDatabase();
    await harness.reset();
  });

  afterAll(async () => {
    await harness?.close();
  });

  async function seedUser(name: string) {
    const [user] = await harness.db.insert(users).values({
      id: crypto.randomUUID(),
      name,
      email: `${name.toLowerCase()}-${crypto.randomUUID()}@example.com`,
      emailVerified: false,
    }).returning();
    await harness.db.insert(accounts).values({
      id: crypto.randomUUID(),
      userId: user!.id,
      accountId: `google-${crypto.randomUUID()}`,
      providerId: "google",
    });
    return user!;
  }

  async function seedLegacySquad() {
    const owner = await seedUser("Owner");
    const [squad] = await harness.db.insert(squads).values({
      name: LEGACY_SQUAD_NAME,
      normalizedHandle: LEGACY_SQUAD_HANDLE,
      createdBy: owner.id,
    }).returning();
    await harness.db.insert(squadMembers).values({ squadId: squad!.id, userId: owner.id });
    return { owner, squad: squad! };
  }

  it("uses the normal join path and remains one row when called twice", async () => {
    const { squad } = await seedLegacySquad();
    const newcomer = await seedUser("Newcomer");

    await expect(ensureLegacySquadMembership(harness.db, newcomer.id)).resolves.toBe(true);
    await expect(ensureLegacySquadMembership(harness.db, newcomer.id)).resolves.toBe(false);

    const rows = await harness.db.select().from(squadMembers)
      .where(eq(squadMembers.squadId, squad.id));
    expect(rows.filter((row) => row.userId === newcomer.id)).toHaveLength(1);
  });

  it("admits account bootstrap when the legacy squad is private", async () => {
    const { squad } = await seedLegacySquad();
    const newcomer = await seedUser("Newcomer");
    await harness.db.update(squads).set({ visibility: "private" })
      .where(eq(squads.id, squad.id));

    await expect(ensureLegacySquadMembership(harness.db, newcomer.id)).resolves.toBe(true);
    expect(await harness.db.select().from(squadMembers)
      .where(eq(squadMembers.userId, newcomer.id))).toHaveLength(1);
  });

  it("audits counts without returning personal account fields", async () => {
    await seedLegacySquad();
    await seedUser("MissingOne");
    await seedUser("MissingTwo");

    const audit = await auditLegacySquadMemberships(harness.db);

    expect(audit).toMatchObject({ totalUsers: 3, legacyMembers: 1 });
    expect(audit.missingUserIds).toHaveLength(2);
    expect(Object.keys(audit).sort()).toEqual([
      "legacyMembers",
      "missingUserIds",
      "totalUsers",
    ]);
  });

  it("backfills every existing account and is empty on a rerun", async () => {
    await seedLegacySquad();
    await seedUser("MissingOne");
    await seedUser("MissingTwo");

    await expect(backfillLegacySquadMemberships(harness.db)).resolves.toBe(2);
    await expect(backfillLegacySquadMemberships(harness.db)).resolves.toBe(0);
    await expect(auditLegacySquadMemberships(harness.db)).resolves.toMatchObject({
      totalUsers: 3,
      legacyMembers: 3,
      missingUserIds: [],
    });
  });

  it("does not audit or resurrect an account tombstone", async () => {
    await seedLegacySquad();
    const deleted = await seedUser("Deleted");
    await harness.db.delete(accounts).where(eq(accounts.userId, deleted.id));

    await expect(backfillLegacySquadMemberships(harness.db)).resolves.toBe(0);
    await expect(auditLegacySquadMemberships(harness.db)).resolves.toMatchObject({
      totalUsers: 1,
      legacyMembers: 1,
      missingUserIds: [],
    });
    expect(await harness.db.select().from(squadMembers)
      .where(eq(squadMembers.userId, deleted.id))).toHaveLength(0);
  });

  /**
   * Two *different* accounts signing in for the first time — the case the retrospective
   * review was asked to press, and the one the idempotency test above does not cover: it
   * repeats one user, where the unique key is the same row.
   *
   * **This does not exercise real concurrency and no test in this repo can today.** PGlite
   * is a single Postgres compiled into this process; two genuinely overlapping transactions
   * are not available to it the way they are to Neon. Claiming the race is closed on a
   * single-threaded harness would be the move this board has already paid for once, when
   * `server/qstash/**` was verified against a mock of QStash.
   *
   * What the race argument actually rests on, both checkable: the unique `(squad_id,
   * user_id)` index exists, and the write is `onConflictDoNothing` rather than a
   * read-then-write, so a second inserter blocks until the first commits and then does
   * nothing. Two different users do not contend at all — different keys. What is pinned
   * here is the outcome, so a future edit back to a read-then-write shape fails here.
   */
  it("keeps two different accounts' first sign-ins independent", async () => {
    const { squad } = await seedLegacySquad();
    const one = await seedUser("One");
    const two = await seedUser("Two");

    await expect(ensureLegacySquadMembership(harness.db, one.id)).resolves.toBe(true);
    await expect(ensureLegacySquadMembership(harness.db, two.id)).resolves.toBe(true);

    const rows = await harness.db.select().from(squadMembers)
      .where(eq(squadMembers.squadId, squad.id));
    // The owner plus both newcomers: neither first sign-in swallowed the other.
    expect(rows).toHaveLength(3);
  });

  /**
   * ⚠️ **Finding, recorded where the behaviour is.** This refusal happens inside Better
   * Auth's user-creation transaction — `bootstrapApplicationUser` calls it after inserting
   * the profile — so a throw here does not degrade sign-up, it **aborts account creation
   * entirely**. An archived legacy squad would stop every new account, with an error about
   * a squad.
   *
   * Not reachable today: nothing in this codebase writes `archivedAt`. It goes live the
   * moment squad archiving is built, which is ordinary product work nobody would expect to
   * touch authentication.
   */
  it("refuses to auto-join an archived legacy squad, like an interactive join", async () => {
    const { squad } = await seedLegacySquad();
    const newcomer = await seedUser("Newcomer");
    await harness.db.update(squads).set({ archivedAt: new Date() }).where(eq(squads.id, squad.id));

    await expect(ensureLegacySquadMembership(harness.db, newcomer.id)).rejects.toMatchObject({
      code: "squad_archived",
    });
  });

  /**
   * CV-109. Proves the failure this row exists to close, on the real call path — not by
   * asserting `legacySquadId` in isolation, but by watching account bootstrap itself break.
   *
   * `BOOTSTRAP_SQUAD_ID` is deliberately unset here. This is the production incident,
   * reproduced: the bootstrap squad's handle changes to match a display name that has moved
   * on, `legacySquadId` finds nothing under the old handle, and `ensureLegacySquadMembership`
   * — the function every account creation calls — throws `internal_error` instead of joining
   * the newcomer. Left in place deliberately so a future edit that deletes the fallback path
   * cannot silently stop failing this way and go unnoticed.
   */
  it("breaks signup when the legacy squad's handle changes and no anchor override is set", async () => {
    const { squad } = await seedLegacySquad();
    await harness.db.update(squads).set({ normalizedHandle: "renamed-squad" }).where(eq(squads.id, squad.id));
    const newcomer = await seedUser("Newcomer");

    await expect(ensureLegacySquadMembership(harness.db, newcomer.id)).rejects.toMatchObject({
      code: "internal_error",
    });
  });

  /**
   * CV-109. Proves the fix, on the exact same reproduction the test above uses — the handle
   * changes, and this time `BOOTSTRAP_SQUAD_ID` names the squad's id instead. Signup must
   * succeed, and must join the newcomer to the same squad row rather than a second one
   * `legacySquadId` invented because the handle lookup found nothing.
   */
  it("keeps signup working after the handle changes, when BOOTSTRAP_SQUAD_ID names the anchor", async () => {
    const { squad } = await seedLegacySquad();
    await harness.db.update(squads).set({ normalizedHandle: "renamed-squad" }).where(eq(squads.id, squad.id));
    const newcomer = await seedUser("Newcomer");

    try {
      vi.stubEnv("BOOTSTRAP_SQUAD_ID", squad.id);
      await expect(ensureLegacySquadMembership(harness.db, newcomer.id)).resolves.toBe(true);

      const rows = await harness.db.select().from(squadMembers).where(eq(squadMembers.squadId, squad.id));
      expect(rows.map((row) => row.userId)).toContain(newcomer.id);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  /**
   * The override is not a silent escape hatch. A mistyped or stale `BOOTSTRAP_SQUAD_ID`
   * naming a row that does not exist must fail exactly as loudly as an unmigrated database
   * always has — never fall back to the handle lookup, which would make a typo look like it
   * worked while quietly resurrecting the old coupling this row exists to remove.
   */
  it("fails loudly rather than falling back, when BOOTSTRAP_SQUAD_ID names no real squad", async () => {
    await seedLegacySquad();
    const newcomer = await seedUser("Newcomer");

    try {
      vi.stubEnv("BOOTSTRAP_SQUAD_ID", crypto.randomUUID());
      await expect(ensureLegacySquadMembership(harness.db, newcomer.id)).rejects.toMatchObject({
        code: "internal_error",
      });
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
